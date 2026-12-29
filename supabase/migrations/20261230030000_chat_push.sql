-- チャットのメッセージが届いたら、スマホに通知する（Web版もスマホアプリ版も）。届け先と送る係は、つつく（20261227150000_poke.sql、20261228120000_poke_app.sql）と同じ
-- 決まり: 通知をオンにしたスマホにだけ送る。「メッセージの通知」をオフにした人・そのチャットを今見ている人・ブロックしている相手には送らない

-- 「メッセージの通知」をオフにした人
create table app.chat_quiet (
  user_id uuid primary key references app.profiles on delete cascade
);

-- 今見ているチャット（room=友達かグループのid）。見ている間、アプリが20秒ごとに知らせる
create table app.chat_looks (
  user_id uuid primary key references app.profiles on delete cascade,
  room uuid not null,
  at timestamptz not null default clock_timestamp()
);

-- チャットの通知は、中身をここに入れておく（つつくは null）。送ると列ごと消える
alter table app.push_queue add column msg jsonb;

-- メッセージが届いたことを、p_to の人たちに通知する。1対1なら p_room と p_name はなし、グループならグループのidと名前を渡す
create function app.tell_chat(p_to uuid[], p_from uuid, p_text text, p_room uuid default null, p_name text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare room uuid := coalesce(p_room, p_from); body text := left(p_text, 120) || case when char_length(p_text) > 120 then '…' else '' end;
begin
  insert into app.push_queue (to_id, who, msg)
    select t.id, p_from, jsonb_build_object('kind', 'chat', 'id', room, 'tag', 'chat-' || room,
        'title', coalesce(p_name, p.name), 'body', case when p_room is null then body else p.name || ': ' || body end)
      from (select distinct x as id from unnest(p_to) x) t join app.profiles p on p.id = p_from
      where t.id <> p_from and not app.blocked(p_from, t.id)
        and not exists (select 1 from app.chat_quiet c where c.user_id = t.id)
        and not exists (select 1 from app.chat_looks l where l.user_id = t.id and l.room = coalesce(p_room, p_from) and l.at > clock_timestamp() - interval '35 seconds')
        and (exists (select 1 from app.web_push w where w.user_id = t.id) or exists (select 1 from app.push_tokens k where k.user_id = t.id and k.poke));
  if found then perform app.push_kick(); end if;
end $$;

create or replace function public.send_message(p_to uuid, p_text text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me();
begin
  if not app.are_friends(me, p_to) then raise exception 'not_friends'; end if;
  insert into app.messages (from_id, to_id, text) values (me, p_to, btrim(p_text));
  perform app.nudge(array[me, p_to], 'state');
  perform app.tell_chat(array[p_to], me, btrim(p_text));
end $$;

-- 今このチャットを見ている（null=見るのをやめた）
create function public.chat_look(p_room uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me();
begin
  if p_room is null then
    delete from app.chat_looks where user_id = me;
  else
    insert into app.chat_looks (user_id, room) values (me, p_room) on conflict (user_id) do update set room = excluded.room, at = clock_timestamp();
  end if;
end $$;

-- 「メッセージの通知」のオン・オフ
create function public.chat_push(p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me();
begin
  if p_on then delete from app.chat_quiet where user_id = me;
  else insert into app.chat_quiet (user_id) values (me) on conflict do nothing; end if;
end $$;

create or replace function public.poke_state() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'block', coalesce((select jsonb_object_agg(f, app.poke_block(auth.uid(), f)) from app.friend_ids(auth.uid()) f), '{}'::jsonb),
    'rest', exists (select 1 from app.poke_rests where user_id = auth.uid() and day = app.today()),
    'chat', not exists (select 1 from app.chat_quiet where user_id = auth.uid()),
    'got', coalesce((select jsonb_agg(jsonb_build_object('from', k.from_id, 'at', k.at, 'today', k.day = app.today()) order by k.at desc)
      from app.pokes k where k.to_id = auth.uid() and k.day > app.today() - 3 and app.are_friends(k.from_id, k.to_id)), '[]'::jsonb));
$$;

-- 合言葉が合えば、鍵と、今送る通知（Web版の分）を渡して列から消す
create or replace function public.push_take(p_hook text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c app.push_config; q app.push_queue; n int; total int; msg jsonb; jobs jsonb := '[]'; subs jsonb; apps jsonb;
begin
  select * into c from app.push_config where hook = p_hook;
  if not found then return null; end if;
  if c.private_key is null then return jsonb_build_object('setup', true); end if;
  for q in delete from app.push_queue where id in (select id from app.push_queue where due <= clock_timestamp() order by id limit 100 for update skip locked) returning * loop
    if q.msg is not null then
      -- チャットのメッセージ。送る係が止まっていて1時間たったもの・友達をやめた人のもの（ブロックも）は送らない
      continue when q.due < clock_timestamp() - interval '1 hour' or app.blocked(q.who, q.to_id)
        or (q.msg ->> 'id' = q.who::text and not app.are_friends(q.who, q.to_id));
      msg := q.msg;
      total := null;
    else
      -- 日が変わった・もう撮った・お休みにした・友達をやめたなら、送らない
      continue when q.day <> app.today() or app.shot_today(q.to_id)
        or exists (select 1 from app.poke_rests where user_id = q.to_id and day = app.today())
        or (q.who is not null and not app.are_friends(q.who, q.to_id));
      select count(*) into total from app.pokes where to_id = q.to_id and day = q.day;
      if q.who is not null then
        select jsonb_build_object('title', p.name || 'からつつかれてます', 'body', '今日の写真、待ってるよ', 'id', q.who, 'tag', 'poke-' || q.who) into msg
          from app.profiles p where p.id = q.who;
      else
        update app.pokes set told = true where to_id = q.to_id and day = q.day and not told;
        get diagnostics n = row_count;
        continue when n = 0;
        msg := jsonb_build_object('title', 'さらに' || n || '人からつつかれました', 'body', '合計' || total || '人が、今日の写真を待っています', 'tag', 'poke-more');
      end if;
      msg := msg || jsonb_build_object('kind', 'poke', 'count', total);
    end if;
    select jsonb_agg(jsonb_build_object('endpoint', w.endpoint, 'keys', jsonb_build_object('p256dh', w.p256dh, 'auth', w.auth))) into subs
      from app.web_push w where w.user_id = q.to_id;
    if subs is not null then jobs := jobs || jsonb_build_object('subs', subs, 'msg', msg); end if;
    -- スマホアプリ版の届け先には、ここから Expo に頼んで送る
    select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('to', t.token, 'title', msg ->> 'title', 'body', msg ->> 'body', 'sound', 'default', 'channelId', msg ->> 'kind',
        'priority', 'high', 'ttl', 21600, 'badge', total, 'data', jsonb_build_object('kind', msg ->> 'kind', 'id', msg ->> 'id')))) into apps
      from app.push_tokens t where t.user_id = q.to_id and t.poke;
    if apps is not null then perform net.http_post(url := 'https://exp.host/--/api/v2/push/send', body := apps); end if;
  end loop;
  return jsonb_build_object('public', c.public_key, 'private', c.private_key, 'jobs', jobs);
end $$;

revoke all on function app.tell_chat(uuid[], uuid, text, uuid, text), public.chat_look(uuid), public.chat_push(boolean) from public, anon, authenticated;
grant execute on function public.chat_look(uuid), public.chat_push(boolean) to authenticated;
