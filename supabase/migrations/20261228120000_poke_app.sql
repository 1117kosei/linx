-- つつかれた通知を、スマホアプリ版（Expo の通知）にも送る。決まりは Web版と同じ（20261227150000_poke.sql）。送る係（supabase/functions/push）は変えなくてよい
-- 届け先ごとに、「近くにいる友達」と「つつく」のどちらの通知をオンにしているかを持つ
alter table app.push_tokens add column near boolean not null default true, add column poke boolean not null default false;

-- 「近くにいる友達」をオンにしたスマホ。前の人がログアウトせずに使っていたスマホなら、その人の設定は引き継がない
create or replace function public.push_token_add(p_token text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me();
begin
  insert into app.push_tokens as t (token, user_id) values (p_token, me)
    on conflict (token) do update set near = true, poke = t.poke and t.user_id = me, user_id = me, seen_at = clock_timestamp();
  delete from app.push_tokens where user_id = me and token not in (select token from app.push_tokens where user_id = me order by seen_at desc limit 5);
end $$;

-- 「つつかれたら通知」のオン・オフ
create function public.poke_token(p_token text, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me();
begin
  if p_on then
    insert into app.push_tokens as t (token, user_id, near, poke) values (p_token, me, false, true)
      on conflict (token) do update set near = t.near and t.user_id = me, poke = true, user_id = me, seen_at = clock_timestamp();
    delete from app.push_tokens where user_id = me and token not in (select token from app.push_tokens where user_id = me order by seen_at desc limit 5);
  else
    delete from app.push_tokens where token = p_token and user_id = me and not near;
    update app.push_tokens set poke = false where token = p_token and user_id = me;
  end if;
end $$;

create or replace function app.near_push(p_to uuid, p_who uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare msgs jsonb;
begin
  select jsonb_agg(jsonb_build_object('to', t.token, 'title', '近くに友達がいるかも', 'body', w.name || 'が近くにいるかも。会えたらリンクしよう',
      'sound', 'default', 'channelId', 'near', 'priority', 'high', 'ttl', 1800, 'data', jsonb_build_object('kind', 'near', 'id', p_who)))
    into msgs from app.push_tokens t, app.profiles w where t.user_id = p_to and t.near and w.id = p_who;
  if msgs is not null then
    perform net.http_post(url := 'https://exp.host/--/api/v2/push/send', body := msgs);
  end if;
end $$;

-- 合言葉が合えば、鍵と、今送る通知（Web版の分）を渡して列から消す
create or replace function public.push_take(p_hook text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c app.push_config; q app.push_queue; n int; total int; msg jsonb; jobs jsonb := '[]'; subs jsonb; apps jsonb;
begin
  select * into c from app.push_config where hook = p_hook;
  if not found then return null; end if;
  if c.private_key is null then return jsonb_build_object('setup', true); end if;
  for q in delete from app.push_queue where id in (select id from app.push_queue where due <= clock_timestamp() order by id limit 100 for update skip locked) returning * loop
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
    select jsonb_agg(jsonb_build_object('endpoint', w.endpoint, 'keys', jsonb_build_object('p256dh', w.p256dh, 'auth', w.auth))) into subs
      from app.web_push w where w.user_id = q.to_id;
    if subs is not null then jobs := jobs || jsonb_build_object('subs', subs, 'msg', msg || jsonb_build_object('kind', 'poke', 'count', total)); end if;
    -- スマホアプリ版の届け先には、ここから Expo に頼んで送る
    select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('to', t.token, 'title', msg ->> 'title', 'body', msg ->> 'body', 'sound', 'default', 'channelId', 'poke',
        'priority', 'high', 'ttl', 21600, 'badge', total, 'data', jsonb_build_object('kind', 'poke', 'id', msg ->> 'id')))) into apps
      from app.push_tokens t where t.user_id = q.to_id and t.poke;
    if apps is not null then perform net.http_post(url := 'https://exp.host/--/api/v2/push/send', body := apps); end if;
  end loop;
  return jsonb_build_object('public', c.public_key, 'private', c.private_key, 'jobs', jobs);
end $$;

revoke all on function public.poke_token(text, boolean) from public, anon;
grant execute on function public.poke_token(text, boolean) to authenticated;
