-- 近くにいる友達のお知らせ（アプリ版だけ）。おたがいにオンにした友達が近くにいるとき、2人のスマホに「◯◯が近くにいるかも」と知らせる。
-- 位置は「近いかどうか」を比べるためだけに使い、どの関数も位置や距離を返さない。
-- 持つのは1人につき最後の1か所だけ（約100mに丸める）。1時間たったら・オフにしたら消す。家や学校などの「鳴らさない場所」はスマホの中だけに持つ
create extension if not exists pg_net;
create extension if not exists pg_cron;

-- だれのお知らせをオンにしているか。相手には見せない
create table app.near_picks (
  user_id uuid not null references app.profiles on delete cascade,
  friend_id uuid not null references app.profiles on delete cascade,
  primary key (user_id, friend_id),
  check (user_id <> friend_id)
);
create index on app.near_picks (friend_id);

create table app.near_spots (
  user_id uuid primary key references app.profiles on delete cascade,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  at timestamptz not null default clock_timestamp()
);

-- 知らせた記録（場所は持たない）。a < b の1行で、同じ2人にすぐもう一度知らせないために使う。1日で消す
create table app.near_hits (
  a uuid not null references app.profiles on delete cascade,
  b uuid not null references app.profiles on delete cascade,
  at timestamptz not null default clock_timestamp(),
  primary key (a, b),
  check (a < b)
);
create index on app.near_hits (b);

-- 通知の届け先（Expo の push token）
create table app.push_tokens (
  token text primary key check (token ~ '^Expo(nent)?PushToken\[[^\]]{1,200}\]$'),
  user_id uuid not null references app.profiles on delete cascade,
  seen_at timestamptz not null default clock_timestamp()
);
create index on app.push_tokens (user_id);

-- 2点の距離（m）
create function app.meters(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision) returns double precision
language sql immutable set search_path = '' as $$
  select 12742000 * asin(least(1, sqrt(sin(radians(lat2 - lat1) / 2) ^ 2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(radians(lng2 - lng1) / 2) ^ 2)));
$$;

-- おたがいにオンにしている友達
create function app.near_pals(me uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select p.friend_id from app.near_picks p join app.near_picks q on q.user_id = p.friend_id and q.friend_id = me
  where p.user_id = me and app.are_friends(me, p.friend_id) and not app.blocked(me, p.friend_id);
$$;

create function app.near_push(p_to uuid, p_who uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare msgs jsonb;
begin
  select jsonb_agg(jsonb_build_object('to', t.token, 'title', '近くに友達がいるかも', 'body', w.name || 'が近くにいるかも。会えたらリンクしよう',
      'sound', 'default', 'channelId', 'near', 'priority', 'high', 'ttl', 1800, 'data', jsonb_build_object('kind', 'near', 'id', p_who)))
    into msgs from app.push_tokens t, app.profiles w where t.user_id = p_to and w.id = p_who;
  if msgs is not null then
    perform net.http_post(url := 'https://exp.host/--/api/v2/push/send', body := msgs);
  end if;
end $$;

create function app.near_clean() returns void
language sql security definer set search_path = '' as $$
  delete from app.near_spots where at < clock_timestamp() - interval '1 hour';
  delete from app.near_hits where at < clock_timestamp() - interval '1 day';
  -- しばらくアプリを開いていないスマホには送らない
  delete from app.push_tokens where seen_at < clock_timestamp() - interval '60 days';
$$;

create function public.near_state() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'picks', coalesce((select jsonb_agg(friend_id) from app.near_picks where user_id = auth.uid()), '[]'::jsonb),
    'hits', coalesce((select jsonb_agg(jsonb_build_object('from', x.f, 'at', x.at) order by x.at desc)
      from (select case when h.a = auth.uid() then h.b else h.a end as f, h.at from app.near_hits h
        where auth.uid() in (h.a, h.b) and h.at > now() - interval '1 day') x where app.are_friends(auth.uid(), x.f)), '[]'::jsonb));
$$;

create function public.near_clear() returns void
language sql security definer set search_path = '' as $$ delete from app.near_spots where user_id = auth.uid(); $$;

create function public.near_pick(p_id uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me();
begin
  if p_on then
    if not app.are_friends(me, p_id) then raise exception 'not_friends'; end if;
    insert into app.near_picks (user_id, friend_id) values (me, p_id) on conflict do nothing;
  else
    delete from app.near_picks where user_id = me and friend_id = p_id;
  end if;
end $$;

-- スマホが動いたときに呼ぶ。近くにいたかどうかは返さない（通知だけで知らせる）
create function public.near_report(p_lat double precision, p_lng double precision) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me(); la double precision := round(p_lat::numeric, 3); ln double precision := round(p_lng::numeric, 3); f uuid;
begin
  -- 2人が同時に送っても、かならず片方がもう片方を見つけられるように1つずつ進める
  perform pg_advisory_xact_lock(76012);
  perform app.near_clean();
  -- おたがいにオンの友達がいなければ、位置は持たない
  if not exists (select 1 from app.near_pals(me)) then perform public.near_clear(); return; end if;
  insert into app.near_spots (user_id, lat, lng) values (me, la, ln)
    on conflict (user_id) do update set lat = excluded.lat, lng = excluded.lng, at = clock_timestamp();
  for f in select s.user_id from app.near_spots s where s.user_id in (select app.near_pals(me)) and app.meters(la, ln, s.lat, s.lng) <= 300
  loop
    -- 同じ2人には20時間に1回まで（だいたい1日1回）
    insert into app.near_hits as h (a, b) values (least(me, f), greatest(me, f))
      on conflict (a, b) do update set at = clock_timestamp() where h.at < clock_timestamp() - interval '20 hours';
    if found then
      perform app.near_push(me, f);
      perform app.near_push(f, me);
      perform app.nudge(array[me, f], 'state');
    end if;
  end loop;
end $$;

create function public.push_token_add(p_token text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me();
begin
  insert into app.push_tokens (token, user_id) values (p_token, me)
    on conflict (token) do update set user_id = me, seen_at = clock_timestamp();
  delete from app.push_tokens where user_id = me and token not in (select token from app.push_tokens where user_id = me order by seen_at desc limit 5);
end $$;

create function public.push_token_drop(p_token text) returns void
language sql security definer set search_path = '' as $$ delete from app.push_tokens where token = p_token and user_id = auth.uid(); $$;

-- 友達をやめたら（ブロックも）、おたがいのオンも消す。また友達になっても、オンにし直すまで知らせない
create function app.near_unfriend() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from app.near_picks where (user_id = old.a and friend_id = old.b) or (user_id = old.b and friend_id = old.a);
  return null;
end $$;
create trigger near_unfriend after delete on app.friends for each row execute function app.near_unfriend();

-- だれも位置を送ってこない間も、古い位置を残さない
select cron.schedule('near-clean', '*/5 * * * *', 'select app.near_clean()');

revoke all on function app.meters(double precision, double precision, double precision, double precision), app.near_pals(uuid), app.near_push(uuid, uuid), app.near_clean(), app.near_unfriend(),
  public.near_state(), public.near_clear(), public.near_pick(uuid, boolean), public.near_report(double precision, double precision), public.push_token_add(text), public.push_token_drop(text) from public, anon;
grant execute on function public.near_state(), public.near_clear(), public.near_pick(uuid, boolean), public.near_report(double precision, double precision),
  public.push_token_add(text), public.push_token_drop(text) to authenticated;
