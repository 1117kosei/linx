-- つつく: チャットから友達を「◯◯からつつかれてます」とつつく。スマホの通知（Web Push）でも知らせる。
-- 決まり: 同じ人へは1日1回。相手が今日もう撮っていたら・0時〜7時・相手がつつかれ休みの間はつつけない。
-- 通知は3人目までは1人ずつ、4人目からは30分ごとに「さらに◯人から」とまとめて1通。相手が今日撮ったら、もう送らない。
create extension if not exists pg_net;
create extension if not exists pg_cron;

create table app.pokes (
  from_id uuid not null references app.profiles on delete cascade,
  to_id uuid not null references app.profiles on delete cascade,
  day date not null default app.today(),
  at timestamptz not null default clock_timestamp(),
  -- 通知の列に入れたか（まだなら、次のまとめに数える）
  told boolean not null default false,
  primary key (to_id, day, from_id),
  check (from_id <> to_id)
);
create index on app.pokes (from_id);

-- 「今日はつつかれ休み」にした日。次の日には自然に終わる
create table app.poke_rests (
  user_id uuid primary key references app.profiles on delete cascade,
  day date not null
);

-- 通知の届け先（ブラウザが作る）。どこへでも送れてしまわないように、ブラウザ会社の届け先だけを受けつける
create table app.web_push (
  endpoint text primary key check (char_length(endpoint) <= 1000 and endpoint ~
    '^https://(web\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)/'),
  user_id uuid not null references app.profiles on delete cascade,
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{22}$'),
  seen_at timestamptz not null default clock_timestamp()
);
create index on app.web_push (user_id);

-- これから送る通知。who があれば1人ずつの通知、なければまとめ（1人につき1つ）
create table app.push_queue (
  id bigint generated always as identity primary key,
  to_id uuid not null references app.profiles on delete cascade,
  who uuid references app.profiles on delete cascade,
  day date not null default app.today(),
  due timestamptz not null default clock_timestamp()
);
create unique index on app.push_queue (to_id) where who is null;
create index on app.push_queue (due);

-- 送る係（supabase/functions/push）の場所と合言葉。通知の鍵は、送る係が最初に呼ばれたときに自分で作ってここに入れる
create table app.push_config (
  one boolean primary key default true check (one),
  url text not null,
  hook text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  public_key text,
  private_key text
);
insert into app.push_config (url) values ('https://xmcsadrgyidkvqufulcc.supabase.co/functions/v1/push');

-- 今日もう撮ったか
create function app.shot_today(x uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from app.post_people pp join app.posts p on p.id = pp.post_id
    where pp.user_id = x and not pp.gone and (p.created_at at time zone 'Asia/Tokyo')::date = app.today());
$$;

-- つつけない理由。null=つつける
create function app.poke_block(me uuid, other uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when extract(hour from now() at time zone 'Asia/Tokyo') < 7 then 'night'
    when exists (select 1 from app.pokes where to_id = other and day = app.today() and from_id = me) then 'done'
    when app.shot_today(other) then 'posted'
    when exists (select 1 from app.poke_rests where user_id = other and day = app.today()) then 'rest'
  end;
$$;

-- 送る係を呼ぶ
create function app.push_kick() returns void
language sql security definer set search_path = '' as $$
  select net.http_post(url := url, body := '{}'::jsonb, headers := jsonb_build_object('Content-Type', 'application/json', 'x-linx-hook', hook)) from app.push_config;
$$;

create function app.push_due() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from app.push_queue where due <= clock_timestamp()) then perform app.push_kick(); end if;
  delete from app.pokes where day < app.today() - 7;
  -- しばらくLinxを開いていないスマホには送らない
  delete from app.web_push where seen_at < clock_timestamp() - interval '60 days';
end $$;

create function public.poke(p_to uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me(); why text; n int;
begin
  if not app.are_friends(me, p_to) or app.blocked(me, p_to) then raise exception 'not_friends'; end if;
  -- 何人目かを数えまちがえないように、同じ人へのつつきは1つずつ進める
  perform pg_advisory_xact_lock(76013, hashtext(p_to::text));
  why := app.poke_block(me, p_to);
  if why is not null then raise exception 'poke_%', why; end if;
  select count(*) into n from app.pokes where to_id = p_to and day = app.today();
  insert into app.pokes (from_id, to_id, told) values (me, p_to, n < 3);
  if n < 3 then
    insert into app.push_queue (to_id, who) values (p_to, me);
    perform app.push_kick();
  else
    insert into app.push_queue (to_id, due) values (p_to, clock_timestamp() + interval '30 minutes') on conflict do nothing;
  end if;
  perform app.nudge(array[me, p_to], 'state');
end $$;

create function public.poke_rest(p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me();
begin
  if p_on then
    insert into app.poke_rests (user_id, day) values (me, app.today()) on conflict (user_id) do update set day = excluded.day;
  else
    delete from app.poke_rests where user_id = me;
  end if;
  perform app.nudge(array(select app.friend_ids(me)) || me, 'state');
end $$;

create function public.poke_state() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'block', coalesce((select jsonb_object_agg(f, app.poke_block(auth.uid(), f)) from app.friend_ids(auth.uid()) f), '{}'::jsonb),
    'rest', exists (select 1 from app.poke_rests where user_id = auth.uid() and day = app.today()),
    'got', coalesce((select jsonb_agg(jsonb_build_object('from', k.from_id, 'at', k.at, 'today', k.day = app.today()) order by k.at desc)
      from app.pokes k where k.to_id = auth.uid() and k.day > app.today() - 3 and app.are_friends(k.from_id, k.to_id)), '[]'::jsonb));
$$;

-- ---------- 通知の届け先 ----------
-- 公開してよいほうの鍵。まだなければ null
create function public.push_key() returns text
language sql stable security definer set search_path = '' as $$ select public_key from app.push_config where auth.uid() is not null; $$;

create function public.web_push_add(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me();
begin
  insert into app.web_push (endpoint, user_id, p256dh, auth) values (p_endpoint, me, p_p256dh, p_auth)
    on conflict (endpoint) do update set user_id = me, p256dh = excluded.p256dh, auth = excluded.auth, seen_at = clock_timestamp();
  delete from app.web_push where user_id = me and endpoint not in (select endpoint from app.web_push where user_id = me order by seen_at desc limit 5);
end $$;

create function public.web_push_drop(p_endpoint text) returns void
language sql security definer set search_path = '' as $$ delete from app.web_push where endpoint = p_endpoint and user_id = auth.uid(); $$;

-- ---------- 送る係だけが呼ぶ（service_role） ----------
-- 合言葉が合えば、鍵と、今送る通知を渡して列から消す
create function public.push_take(p_hook text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c app.push_config; q app.push_queue; n int; total int; msg jsonb; jobs jsonb := '[]'; subs jsonb;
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
  end loop;
  return jsonb_build_object('public', c.public_key, 'private', c.private_key, 'jobs', jobs);
end $$;

-- 鍵は最初の1回だけ入る（作り直すと、みんなの届け先が使えなくなるため）
create function public.push_setup(p_hook text, p_public text, p_private text) returns void
language sql security definer set search_path = '' as $$
  update app.push_config set public_key = p_public, private_key = p_private where hook = p_hook and private_key is null;
$$;

-- もう使えない届け先を消す
create function public.push_gone(p_hook text, p_endpoints text[]) returns void
language sql security definer set search_path = '' as $$
  delete from app.web_push where endpoint = any (p_endpoints) and exists (select 1 from app.push_config where hook = p_hook);
$$;

select cron.schedule('push-due', '*/5 * * * *', 'select app.push_due()');

revoke all on function app.poke_block(uuid, uuid), app.shot_today(uuid), app.push_kick(), app.push_due(),
  public.poke(uuid), public.poke_rest(boolean), public.poke_state(), public.push_key(), public.web_push_add(text, text, text), public.web_push_drop(text),
  public.push_take(text), public.push_setup(text, text, text), public.push_gone(text, text[]) from public, anon, authenticated;
grant execute on function public.poke(uuid), public.poke_rest(boolean), public.poke_state(), public.push_key(), public.web_push_add(text, text, text), public.web_push_drop(text) to authenticated;
grant execute on function public.push_take(text), public.push_setup(text, text, text), public.push_gone(text, text[]) to service_role;
