-- Linx のサーバー（Supabase）。
-- 表はすべて app スキーマに置き、アプリからは直接さわれない。読み書きは下の public の関数だけを通す
-- （だれが何を見られるかを、関数の中の1か所で決めるため）。

create schema app;

-- ---------- 表 ----------
create table app.profiles (
  id uuid primary key references auth.users on delete cascade,
  handle text not null unique check (handle ~ '^[a-z0-9._]{3,20}$'),
  name text not null check (char_length(btrim(name)) between 1 and 20),
  bio text not null default '' check (char_length(bio) <= 60),
  color text not null check (color ~ '^#[0-9A-Fa-f]{6}$'),
  month smallint not null check (month between 1 and 12),
  day smallint not null check (day between 1 and 31),
  photo text,
  pins uuid[] not null default '{}' check (cardinality(pins) <= 6),
  -- 招待URLとQRコードに入る合言葉。持っている人はすぐ友達になれる
  invite text not null unique default replace(gen_random_uuid()::text, '-', ''),
  created_at timestamptz not null default now()
);

-- 友達は a < b の1行で持つ
create table app.friends (
  a uuid not null references app.profiles on delete cascade,
  b uuid not null references app.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (a, b),
  check (a < b)
);
create index on app.friends (b);

create table app.requests (
  from_id uuid not null references app.profiles on delete cascade,
  to_id uuid not null references app.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (from_id, to_id),
  check (from_id <> to_id)
);
create index on app.requests (to_id);

create table app.blocks (
  who uuid not null references app.profiles on delete cascade,
  target uuid not null references app.profiles on delete cascade,
  primary key (who, target)
);
create index on app.blocks (target);

create table app.posts (
  id uuid primary key default gen_random_uuid(),
  title text not null default '' check (char_length(title) <= 30),
  created_at timestamptz not null default now()
);
create index on app.posts (created_at);

-- 一緒に撮った人と、その人が撮った1枚
create table app.post_people (
  post_id uuid not null references app.posts on delete cascade,
  user_id uuid not null references app.profiles on delete cascade,
  pos smallint not null,
  photo text,
  primary key (post_id, user_id)
);
create index on app.post_people (user_id);
create index on app.post_people (photo);

create table app.reactions (
  post_id uuid not null references app.posts on delete cascade,
  user_id uuid not null references app.profiles on delete cascade,
  shape text not null check (shape in ('heart', 'star')),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table app.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references app.posts on delete cascade,
  user_id uuid not null references app.profiles on delete cascade,
  text text not null check (char_length(btrim(text)) between 1 and 120),
  created_at timestamptz not null default now()
);
create index on app.comments (post_id);

create table app.messages (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references app.profiles on delete cascade,
  to_id uuid not null references app.profiles on delete cascade,
  text text not null check (char_length(btrim(text)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index on app.messages (from_id, to_id, created_at desc);
create index on app.messages (to_id, from_id, created_at desc);

create table app.wishes (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references app.profiles on delete cascade,
  to_id uuid not null references app.profiles on delete cascade,
  stamp text not null check (char_length(stamp) <= 8),
  text text not null check (char_length(btrim(text)) between 1 and 80),
  -- 届く日（誕生日）。それまでは書いた本人にしか見えない
  deliver_on date not null,
  created_at timestamptz not null default now(),
  unique (from_id, to_id, deliver_on)
);
create index on app.wishes (to_id);

create table app.annivs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app.profiles on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 20),
  month smallint not null check (month between 1 and 12),
  day smallint not null check (day between 1 and 31),
  emoji text not null check (char_length(emoji) <= 8)
);
create index on app.annivs (user_id);

-- リンク中の集まり。「リンクをはじめる」で1人ずつの集まりができ、振る・QR・番号でひとつにまとまる
create table app.link_sessions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  take int not null default 0,
  shoot_at timestamptz,
  post_id uuid references app.posts on delete set null,
  created_at timestamptz not null default now()
);
create table app.link_members (
  user_id uuid primary key references app.profiles on delete cascade,
  session_id uuid not null references app.link_sessions on delete cascade,
  ready boolean not null default false,
  photo text,
  photo_take int,
  shook_at timestamptz,
  joined_at timestamptz not null default clock_timestamp()
);
create index on app.link_members (session_id);

-- ---------- 中だけで使う関数 ----------
create function app.are_friends(x uuid, y uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from app.friends where a = least(x, y) and b = greatest(x, y));
$$;

create function app.blocked(x uuid, y uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from app.blocks where (who = x and target = y) or (who = y and target = x));
$$;

create function app.friend_ids(x uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select case when a = x then b else a end from app.friends where a = x or b = x;
$$;

-- 投稿は、写っている人と、写っている人の友達が見られる
create function app.can_see_post(p uuid, x uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from app.post_people pp where pp.post_id = p and (pp.user_id = x or app.are_friends(pp.user_id, x)))
    and not exists (select 1 from app.post_people pp where pp.post_id = p and app.blocked(pp.user_id, x));
$$;

create function app.can_see_photo(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select path like 'avatar/%'
    or path like 'link/%/' || auth.uid() || '/%'
    or exists (select 1 from app.link_members m where m.user_id = auth.uid() and path like 'link/' || m.session_id || '/%')
    or exists (select 1 from app.post_people pp where pp.photo = path and app.can_see_post(pp.post_id, auth.uid()));
$$;

create function app.can_put_photo(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select path like 'avatar/' || auth.uid() || '/%'
    or exists (select 1 from app.link_members m where m.user_id = auth.uid() and path like 'link/' || m.session_id || '/' || auth.uid() || '/%');
$$;

create function app.today() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'Asia/Tokyo')::date; $$;

-- 次の誕生日（今日ならその日）。2月29日は、うるう年でなければ3月1日
create function app.next_birthday(m int, d int) returns date
language sql stable set search_path = '' as $$
  select min(x) from (
    select make_date(extract(year from app.today())::int + k, m, 1) + (d - 1) as x from generate_series(0, 1) k
  ) t where x >= app.today();
$$;

-- 友達でない人には誕生日と紹介文を出さない
create function app.person(p app.profiles, is_full boolean) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'name', p.name, 'handle', p.handle, 'color', p.color, 'photo', p.photo)
    || case when is_full then jsonb_build_object('month', p.month, 'day', p.day, 'bio', p.bio) else '{}'::jsonb end;
$$;

-- 「何か変わったよ」とだけ知らせる。中身はアプリが取り直す
create function app.nudge(ids uuid[], kind text) returns void
language plpgsql security definer set search_path = '' as $$
declare i uuid;
begin
  for i in select distinct x from unnest(ids) x where x is not null loop
    perform realtime.send(jsonb_build_object('kind', kind), 'changed', 'u:' || i, true);
  end loop;
end $$;

create function app.need_me() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from app.profiles where id = auth.uid()) then raise exception 'no_profile'; end if;
  return auth.uid();
end $$;

create function app.befriend(x uuid, y uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if x = y then return; end if;
  insert into app.friends (a, b) values (least(x, y), greatest(x, y)) on conflict do nothing;
  delete from app.requests where (from_id = x and to_id = y) or (from_id = y and to_id = x);
end $$;

-- 投稿に反応やコメントがついたときに知らせる相手: 見られる人みんな
create function app.post_audience(p uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select array_agg(distinct x) from (
    select user_id as x from app.post_people where post_id = p
    union select f from app.post_people pp, app.friend_ids(pp.user_id) f where pp.post_id = p
  ) t;
$$;

create function app.link_ids(s uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select array_agg(user_id) from app.link_members where session_id = s;
$$;

-- ---------- アカウント ----------
create function public.handle_free(p_handle text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from app.profiles where handle = p_handle and id is distinct from auth.uid());
$$;

create function public.create_profile(p_name text, p_handle text, p_month int, p_day int, p_color text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  insert into app.profiles (id, name, handle, month, day, color)
  values (auth.uid(), btrim(p_name), p_handle, p_month, p_day, p_color);
end $$;

create function public.update_profile(p_name text, p_handle text, p_bio text, p_month int, p_day int, p_photo text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me();
begin
  if p_photo is not null and p_photo not like 'avatar/' || me || '/%' then raise exception 'bad_photo'; end if;
  update app.profiles set name = btrim(p_name), handle = p_handle, bio = p_bio, month = p_month, day = p_day, photo = p_photo where id = me;
  perform app.nudge(array(select app.friend_ids(me)) || me, 'state');
end $$;

create function public.set_pins(p_pins uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me();
begin
  if exists (select 1 from unnest(p_pins) x where not exists (select 1 from app.post_people where post_id = x and user_id = me)) then
    raise exception 'bad_pin';
  end if;
  update app.profiles set pins = p_pins where id = me;
end $$;

-- ---------- 友達 ----------
create function app.look(p app.profiles, me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select app.person(p, false) || jsonb_build_object('status', case
    when p.id = me then 'me'
    when app.are_friends(p.id, me) then 'friend'
    when exists (select 1 from app.requests where from_id = me and to_id = p.id) then 'sent'
    when exists (select 1 from app.requests where from_id = p.id and to_id = me) then 'received'
    else 'none' end);
$$;

create function public.find_person(p_handle text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select app.look(p, auth.uid()) from app.profiles p
  where p.handle = p_handle and app.need_me() is not null and not app.blocked(p.id, auth.uid());
$$;

create function public.find_invite(p_invite text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select app.look(p, auth.uid()) from app.profiles p
  where p.invite = p_invite and app.need_me() is not null and not app.blocked(p.id, auth.uid());
$$;

create function public.accept_invite(p_invite text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me(); other uuid;
begin
  select id into other from app.profiles where invite = p_invite;
  if other is null or other = me or app.blocked(other, me) then raise exception 'bad_invite'; end if;
  perform app.befriend(me, other);
  perform app.nudge(array[me, other], 'state');
  return other;
end $$;

-- IDでさがした人への友達申請。相手からも届いていたら、その場で友達になる
create function public.request_friend(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me();
begin
  if p_id = me or app.blocked(p_id, me) or not exists (select 1 from app.profiles where id = p_id) then raise exception 'not_found'; end if;
  if app.are_friends(me, p_id) then return 'friend'; end if;
  if exists (select 1 from app.requests where from_id = p_id and to_id = me) then
    perform app.befriend(me, p_id);
    perform app.nudge(array[me, p_id], 'state');
    return 'friend';
  end if;
  insert into app.requests (from_id, to_id) values (me, p_id) on conflict do nothing;
  perform app.nudge(array[p_id], 'state');
  return 'sent';
end $$;

create function public.answer_request(p_from uuid, p_ok boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me();
begin
  delete from app.requests where from_id = p_from and to_id = me;
  if not found then return; end if;
  if p_ok then
    perform app.befriend(me, p_from);
    perform app.nudge(array[me, p_from], 'state');
  end if;
end $$;

create function public.unfriend(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me();
begin
  delete from app.friends where a = least(me, p_id) and b = greatest(me, p_id);
  perform app.nudge(array[me, p_id], 'state');
end $$;

create function public.block_person(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me();
begin
  if p_id = me then return; end if;
  insert into app.blocks (who, target) values (me, p_id) on conflict do nothing;
  delete from app.requests where (from_id = me and to_id = p_id) or (from_id = p_id and to_id = me);
  perform public.unfriend(p_id);
end $$;

-- ---------- 投稿への反応・コメント ----------
create function public.react(p_post uuid, p_shape text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me();
begin
  if not app.can_see_post(p_post, me) then raise exception 'not_found'; end if;
  if p_shape is null then
    delete from app.reactions where post_id = p_post and user_id = me;
  else
    insert into app.reactions (post_id, user_id, shape) values (p_post, me, p_shape)
    on conflict (post_id, user_id) do update set shape = excluded.shape, created_at = now();
  end if;
  perform app.nudge(app.post_audience(p_post), 'state');
end $$;

create function public.add_comment(p_post uuid, p_text text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me();
begin
  if not app.can_see_post(p_post, me) then raise exception 'not_found'; end if;
  insert into app.comments (post_id, user_id, text) values (p_post, me, btrim(p_text));
  perform app.nudge(app.post_audience(p_post), 'state');
end $$;

-- ---------- チャット・寄せ書き・記念日 ----------
create function public.send_message(p_to uuid, p_text text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me();
begin
  if not app.are_friends(me, p_to) then raise exception 'not_friends'; end if;
  insert into app.messages (from_id, to_id, text) values (me, p_to, btrim(p_text));
  perform app.nudge(array[me, p_to], 'state');
end $$;

create function public.add_wish(p_to uuid, p_stamp text, p_text text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me(); d date;
begin
  if not app.are_friends(me, p_to) then raise exception 'not_friends'; end if;
  select app.next_birthday(month, day) into d from app.profiles where id = p_to;
  insert into app.wishes (from_id, to_id, stamp, text, deliver_on) values (me, p_to, p_stamp, btrim(p_text), d)
  on conflict (from_id, to_id, deliver_on) do update set stamp = excluded.stamp, text = excluded.text;
  if d = app.today() then
    perform app.nudge(array(select app.friend_ids(p_to)) || p_to, 'state');
  end if;
end $$;

create function public.add_anniv(p_title text, p_month int, p_day int, p_emoji text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me();
begin
  insert into app.annivs (user_id, title, month, day, emoji) values (me, btrim(p_title), p_month, p_day, p_emoji);
  perform app.nudge(array(select app.friend_ids(me)) || me, 'state');
end $$;

-- ---------- 画面に出すもの全部 ----------
create function public.linx_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  fs uuid[];
  seen uuid[];
  others uuid[];
  out jsonb;
begin
  if not exists (select 1 from app.profiles where id = me) then return null; end if;
  fs := array(select app.friend_ids(me));
  -- 自分が写っている投稿は全部、友達のは最近のものだけ（「今日」かどうかはスマホの時計で決める）
  seen := array(
    (select p.id from app.posts p join app.post_people pp on pp.post_id = p.id and pp.user_id = me order by p.created_at desc limit 400)
    union
    (select p.id from app.posts p where p.created_at > now() - interval '36 hours' and app.can_see_post(p.id, me) order by p.created_at desc limit 200)
  );
  others := array(
    select x from (
      select user_id as x from app.post_people where post_id = any (seen)
      union select user_id from app.comments where post_id = any (seen)
      union select r.user_id from app.reactions r join app.post_people pp on pp.post_id = r.post_id and pp.user_id = me where r.post_id = any (seen)
      union select from_id from app.wishes where (to_id = me or to_id = any (fs)) and deliver_on <= app.today()
    ) t where x <> me and x <> all (fs)
  );
  select jsonb_build_object(
    'me', app.person(p, true) || jsonb_build_object('invite', p.invite, 'pins', p.pins),
    'friends', coalesce((
      select jsonb_agg(app.person(q, true) || jsonb_build_object('since', f.created_at, 'pins', coalesce((
          select jsonb_agg(jsonb_build_object('id', po.id, 'title', po.title, 'at', po.created_at,
            'photos', (select jsonb_agg(pp.photo order by pp.pos) from app.post_people pp where pp.post_id = po.id and pp.photo is not null)) order by k.n)
          from unnest(q.pins) with ordinality k(pid, n) join app.posts po on po.id = k.pid where app.can_see_post(po.id, me)), '[]'::jsonb))
        order by f.created_at)
      from app.friends f join app.profiles q on q.id = case when f.a = me then f.b else f.a end where me in (f.a, f.b)), '[]'::jsonb),
    'people', coalesce((select jsonb_agg(app.person(q, false)) from app.profiles q where q.id = any (others)), '[]'::jsonb),
    'requests', coalesce((select jsonb_agg(app.person(q, false) || jsonb_build_object('at', r.created_at) order by r.created_at desc)
      from app.requests r join app.profiles q on q.id = r.from_id where r.to_id = me), '[]'::jsonb),
    'posts', coalesce((
      select jsonb_agg(jsonb_build_object('id', po.id, 'title', po.title, 'at', po.created_at,
        'people', (select jsonb_agg(jsonb_build_object('id', pp.user_id, 'photo', pp.photo) order by pp.pos) from app.post_people pp where pp.post_id = po.id),
        -- だれが反応したかは、写っている人だけが見られる
        'reactions', coalesce((select jsonb_agg(jsonb_build_object('shape', r.shape, 'at', r.created_at,
            'who', case when r.user_id = me or exists (select 1 from app.post_people pp where pp.post_id = po.id and pp.user_id = me) then r.user_id end) order by r.created_at)
          from app.reactions r where r.post_id = po.id), '[]'::jsonb),
        'comments', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'who', c.user_id, 'text', c.text, 'at', c.created_at) order by c.created_at)
          from app.comments c where c.post_id = po.id and not app.blocked(c.user_id, me)), '[]'::jsonb)
      ) order by po.created_at desc) from app.posts po where po.id = any (seen)), '[]'::jsonb),
    'messages', coalesce((
      select jsonb_agg(jsonb_build_object('id', m.id, 'from', m.from_id, 'to', m.to_id, 'text', m.text, 'at', m.created_at) order by m.created_at)
      from unnest(fs) f cross join lateral (
        select * from app.messages x where (x.from_id = me and x.to_id = f) or (x.from_id = f and x.to_id = me) order by x.created_at desc limit 50) m), '[]'::jsonb),
    'wishes', coalesce((
      select jsonb_agg(jsonb_build_object('id', w.id, 'from', w.from_id, 'to', w.to_id, 'stamp', w.stamp, 'text', w.text, 'at', greatest(w.created_at, w.deliver_on::timestamp at time zone 'Asia/Tokyo')) order by w.created_at desc)
      from app.wishes w
      where w.deliver_on > app.today() - 330 and not app.blocked(w.from_id, me)
        and (w.from_id = me or (w.deliver_on <= app.today() and (w.to_id = me or w.to_id = any (fs))))), '[]'::jsonb),
    'annivs', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'who', a.user_id, 'title', a.title, 'month', a.month, 'day', a.day, 'emoji', a.emoji))
      from app.annivs a where a.user_id = me or a.user_id = any (fs)), '[]'::jsonb)
  ) into out from app.profiles p where p.id = me;
  return out;
end $$;

-- ---------- リンクして撮る ----------
create function public.link_state() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('now', clock_timestamp(), 'id', s.id, 'code', s.code, 'take', s.take, 'shootAt', s.shoot_at, 'postId', s.post_id,
    'people', (select jsonb_agg(app.person(p, false) || jsonb_build_object('ready', m.ready, 'shot', case when m.photo_take = s.take then m.photo end) order by m.joined_at)
      from app.link_members m join app.profiles p on p.id = m.user_id where m.session_id = s.id))
  from app.link_members x join app.link_sessions s on s.id = x.session_id where x.user_id = auth.uid();
$$;

-- 顔ぶれが変わったら、全員がもう一度「○人で撮る」を押すまで撮れない（知らない人とつながったまま撮られないように）
create function app.link_changed(s uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update app.link_members set ready = false where session_id = s;
  perform app.nudge(app.link_ids(s), 'link');
end $$;

create function public.link_leave() returns void
language plpgsql security definer set search_path = '' as $$
declare s uuid;
begin
  delete from app.link_members where user_id = auth.uid() returning session_id into s;
  if s is null then return; end if;
  if exists (select 1 from app.link_members where session_id = s) then
    if exists (select 1 from app.link_sessions where id = s and post_id is null) then perform app.link_changed(s); end if;
  else
    delete from app.link_sessions where id = s;
  end if;
end $$;

create function public.link_start() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me(); s uuid; c text;
begin
  perform pg_advisory_xact_lock(76011);
  perform public.link_leave();
  delete from app.link_sessions where created_at < now() - interval '1 day';
  loop
    c := lpad(floor(random() * 1000000)::int::text, 6, '0');
    exit when not exists (select 1 from app.link_sessions where code = c);
  end loop;
  insert into app.link_sessions (code) values (c) returning id into s;
  insert into app.link_members (user_id, session_id) values (me, s);
  return public.link_state();
end $$;

-- もう撮りはじめた集まりには入れない。ブロックしている人どうしは同じ集まりにならない
create function app.link_merge(a uuid, b uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if a = b then return true; end if;
  if exists (select 1 from app.link_sessions where id in (a, b) and (shoot_at is not null or post_id is not null)) then return false; end if;
  if exists (select 1 from app.link_members x, app.link_members y where x.session_id = a and y.session_id = b and app.blocked(x.user_id, y.user_id)) then return false; end if;
  update app.link_members set session_id = a, joined_at = clock_timestamp() where session_id = b;
  delete from app.link_sessions where id = b;
  perform app.link_changed(a);
  return true;
end $$;

-- 振った。3秒以内に振った人がいれば、同じ集まりになる
create function public.link_shake() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me(); mine uuid; o uuid;
begin
  perform pg_advisory_xact_lock(76011);
  update app.link_members set shook_at = clock_timestamp() where user_id = me returning session_id into mine;
  if mine is null then raise exception 'no_link'; end if;
  for o in select session_id from app.link_members
    where session_id <> mine and shook_at > clock_timestamp() - interval '3 seconds' group by session_id
  loop
    perform app.link_merge(mine, o);
  end loop;
  return public.link_state();
end $$;

-- QRコードか6けたの番号で入る
create function public.link_join(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me(); mine uuid; o uuid;
begin
  perform pg_advisory_xact_lock(76011);
  select id into o from app.link_sessions where code = p_code and created_at > now() - interval '3 hours';
  if o is null then raise exception 'bad_code'; end if;
  select session_id into mine from app.link_members where user_id = me;
  if mine is null then
    mine := (public.link_start() ->> 'id')::uuid;
  end if;
  if not app.link_merge(o, mine) then raise exception 'bad_code'; end if;
  return public.link_state();
end $$;

create function public.link_remove(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me(); s uuid;
begin
  perform pg_advisory_xact_lock(76011);
  select m.session_id into s from app.link_members m join app.link_sessions x on x.id = m.session_id
    where m.user_id = me and x.shoot_at is null and x.post_id is null;
  if s is not null and p_id <> me then
    delete from app.link_members where user_id = p_id and session_id = s;
    perform app.link_changed(s);
    perform app.nudge(array[p_id], 'link');
  end if;
  return public.link_state();
end $$;

create function public.link_ready(p_ids uuid[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me(); s uuid;
begin
  perform pg_advisory_xact_lock(76011);
  select session_id into s from app.link_members where user_id = me;
  -- 画面に見えていた顔ぶれと今の顔ぶれが同じときだけ「準備できた」にする
  if s is not null and array(select x from unnest(app.link_ids(s)) x order by x) = array(select x from unnest(p_ids) x order by x) then
    update app.link_members set ready = true where user_id = me;
    perform app.nudge(app.link_ids(s), 'link');
  end if;
  return public.link_state();
end $$;

-- 誰か1人が押すと、全員のスマホが同じ時刻にシャッターを切る。撮り直しは3人まで
create function public.link_shoot() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me(); s app.link_sessions; n int; ok int; got int;
begin
  perform pg_advisory_xact_lock(76011);
  select x.* into s from app.link_sessions x join app.link_members m on m.session_id = x.id where m.user_id = me;
  if s.id is null or s.post_id is not null then raise exception 'no_link'; end if;
  select count(*), count(*) filter (where ready), count(*) filter (where photo_take = s.take) into n, ok, got
    from app.link_members where session_id = s.id;
  if n < 2 or ok < n then raise exception 'not_ready'; end if;
  if s.shoot_at is not null then
    if s.shoot_at > now() - interval '2 seconds' then return public.link_state(); end if;
    -- 4人以上は一発勝負。ただし写真がそろわなかったときは、やり直せる
    if n > 3 and (got = n or s.shoot_at > now() - interval '10 seconds') then raise exception 'one_shot'; end if;
  end if;
  update app.link_sessions set take = take + 1, shoot_at = clock_timestamp() + interval '4 seconds' where id = s.id;
  perform app.nudge(app.link_ids(s.id), 'link');
  return public.link_state();
end $$;

create function public.link_photo(p_take int, p_path text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me(); s app.link_sessions;
begin
  select x.* into s from app.link_sessions x join app.link_members m on m.session_id = x.id where m.user_id = me;
  if s.id is null or p_path not like 'link/' || s.id || '/' || me || '/%' then raise exception 'bad_photo'; end if;
  if s.take = p_take and s.post_id is null then
    update app.link_members set photo = p_path, photo_take = p_take where user_id = me;
    perform app.nudge(app.link_ids(s.id), 'link');
  end if;
  return public.link_state();
end $$;

-- 全員の今日の投稿にする。いっしょに撮った人どうしは、ここで友達になる
create function public.link_post(p_title text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me(); s app.link_sessions; n int; got int; ids uuid[]; i int; j int; new_id uuid;
begin
  perform pg_advisory_xact_lock(76011);
  select x.* into s from app.link_sessions x join app.link_members m on m.session_id = x.id where m.user_id = me;
  if s.id is null then raise exception 'no_link'; end if;
  if s.post_id is not null then return public.link_state(); end if; -- ほかの人が先に投稿した
  select count(*), count(*) filter (where photo_take = s.take) into n, got from app.link_members where session_id = s.id;
  if s.take = 0 or got < 2 or (got < n and s.shoot_at > now() - interval '10 seconds') then raise exception 'not_ready'; end if;
  insert into app.posts (title) values (btrim(p_title)) returning id into new_id;
  insert into app.post_people (post_id, user_id, pos, photo)
    select new_id, user_id, row_number() over (order by joined_at), case when photo_take = s.take then photo end
    from app.link_members where session_id = s.id;
  update app.link_sessions set post_id = new_id where id = s.id;
  ids := app.link_ids(s.id);
  for i in 1 .. n loop
    for j in i + 1 .. n loop perform app.befriend(ids[i], ids[j]); end loop;
  end loop;
  perform app.nudge(ids, 'link');
  perform app.nudge(app.post_audience(new_id), 'state');
  return public.link_state();
end $$;

-- ---------- 使える人をしぼる ----------
revoke all on all functions in schema app from public, anon;
revoke all on all functions in schema public from public, anon;
grant usage on schema app to authenticated;
grant execute on function app.can_see_photo(text), app.can_put_photo(text) to authenticated;
grant execute on function
  public.handle_free(text), public.create_profile(text, text, int, int, text), public.update_profile(text, text, text, int, int, text),
  public.set_pins(uuid[]), public.find_person(text), public.find_invite(text), public.accept_invite(text), public.request_friend(uuid),
  public.answer_request(uuid, boolean), public.unfriend(uuid), public.block_person(uuid), public.react(uuid, text), public.add_comment(uuid, text),
  public.send_message(uuid, text), public.add_wish(uuid, text, text), public.add_anniv(text, int, int, text), public.linx_state(),
  public.link_state(), public.link_leave(), public.link_start(), public.link_shake(), public.link_join(text), public.link_remove(uuid),
  public.link_ready(uuid[]), public.link_shoot(), public.link_photo(int, text), public.link_post(text)
  to authenticated;

-- 写真の置き場所（非公開。見る権利のある人だけが、期限つきのURLを作れる）
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 3145728, array['image/jpeg']);
create policy "linx photos read" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and app.can_see_photo(name));
create policy "linx photos put" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and app.can_put_photo(name));

-- 「変わったよ」の知らせは本人だけが受け取れる
create policy "linx own channel" on realtime.messages for select to authenticated
  using ((select realtime.topic()) = 'u:' || (select auth.uid()));
