-- グループチャットと、グループの遠隔リンク（声なし・写真だけ）。20261230030000_chat_push.sql（app.tell_chat）のあとに流す。
-- 決まり: 自分も入れて8人まで。足せるのは自分の友達だけ。メンバーどうしは友達でなくてもよく、名前と写真だけ見える（誕生日は出さない）。
-- あとから入った人には、入る前の話は見えない。ブロックしている人どうしは同じグループに入れず、あとからブロックしたら発言を見せない。
-- 遠隔リンクは、呼ぶ人が会って1回リンクした友達を2人以上呼ぶ。グループごとに1日1回で、1対1の回数とは別。撮りはじめたら、あとから入れない
create table app.groups (
  id uuid primary key default gen_random_uuid(),
  -- 空なら、画面でメンバーの名前をならべる
  name text not null default '' check (char_length(name) <= 20),
  created_at timestamptz not null default now()
);
create table app.group_members (
  group_id uuid not null references app.groups on delete cascade,
  user_id uuid not null references app.profiles on delete cascade,
  joined_at timestamptz not null default clock_timestamp(),
  primary key (group_id, user_id)
);
create index on app.group_members (user_id);
create table app.group_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references app.groups on delete cascade,
  -- 空なら、だれかが入った・抜けたなどのお知らせ
  from_id uuid references app.profiles on delete cascade,
  text text not null check (char_length(btrim(text)) between 1 and 1000),
  created_at timestamptz not null default clock_timestamp()
);
create index on app.group_messages (group_id, created_at desc);
create index on app.group_messages (from_id);
alter table app.groups enable row level security;
alter table app.group_members enable row level security;
alter table app.group_messages enable row level security;
revoke all on app.groups, app.group_members, app.group_messages from public, anon, authenticated;
create trigger words before insert or update of name on app.groups for each row execute function app.check_words('name');
create trigger words before insert or update of text on app.group_messages for each row execute function app.check_words('text');

-- どのグループで撮ったか。グループがなくなっても「グループで撮った」ことは残す（1対1の回数に数えないため）ので、参照にしない
alter table app.posts add column group_id uuid;
create index on app.posts (group_id) where group_id is not null;
alter table app.link_sessions add column group_id uuid references app.groups on delete set null;
create index on app.link_sessions (group_id) where group_id is not null;
-- グループでは、1つの集まりに何人も呼ぶ
alter table app.remote_calls add column group_id uuid references app.groups on delete cascade;
alter table app.remote_calls drop constraint remote_calls_session_id_key;
create unique index on app.remote_calls (session_id, to_id);
create index on app.remote_calls (group_id) where group_id is not null;

create function app.in_group(g uuid, x uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select exists (select 1 from app.group_members where group_id = g and user_id = x); $$;

create function app.group_ids(g uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$ select coalesce(array_agg(user_id order by joined_at, user_id), '{}') from app.group_members where group_id = g; $$;

create function app.need_group(g uuid) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := app.need_me();
begin
  if not app.in_group(g, me) then raise exception 'not_found'; end if;
  return me;
end $$;

-- 抜けた・アカウントを消した: 残った人に知らせる。だれもいなくなったグループは、話もふくめて消す
create function app.group_left() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from app.group_members where group_id = old.group_id) then
    perform app.nudge(app.group_ids(old.group_id) || old.user_id, 'state');
  else
    delete from app.groups where id = old.group_id;
    perform app.nudge(array[old.user_id], 'state');
  end if;
  return null;
end $$;
create trigger group_left after delete on app.group_members for each row execute function app.group_left();

-- 友達を入れる。作るときと足すときで同じ決まり
create function app.group_put(g uuid, me uuid, ids uuid[]) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare fresh uuid[];
begin
  fresh := array(select x from unnest(ids) with ordinality t(x, n) where x is not null and not app.in_group(g, x) group by x order by min(n));
  if exists (select 1 from unnest(fresh) x where not app.are_friends(me, x)) then raise exception 'not_friends'; end if;
  if cardinality(fresh) + (select count(*) from app.group_members where group_id = g) > 8 then raise exception 'group_full'; end if;
  -- えらんだ順にならべる
  insert into app.group_members (group_id, user_id, joined_at) select g, x, clock_timestamp() - (9 - n) * interval '1 microsecond' from unnest(fresh) with ordinality t(x, n);
  if exists (select 1 from app.group_members a join app.group_members b on b.group_id = a.group_id
    where a.group_id = g and a.user_id = any (fresh) and app.blocked(a.user_id, b.user_id)) then raise exception 'group_blocked'; end if;
  return fresh;
end $$;

create function public.create_group(p_name text, p_ids uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me(); g uuid;
begin
  if (select count(*) from app.group_members where user_id = me) >= 50 then raise exception 'too_many'; end if;
  insert into app.groups (name) values (btrim(p_name)) returning id into g;
  insert into app.group_members (group_id, user_id) values (g, me);
  if coalesce(cardinality(app.group_put(g, me, p_ids)), 0) < 2 then raise exception 'too_few'; end if;
  -- 入ったのと同じ時刻だと、全員に見える
  insert into app.group_messages (group_id, text) select g, name || 'がグループを作りました' from app.profiles where id = me;
  perform app.nudge(app.group_ids(g), 'state');
  return g;
end $$;

create function public.add_group_members(p_group uuid, p_ids uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_group(p_group); fresh uuid[];
begin
  -- 同時に足しても8人をこえないように、グループごとに1つずつ進める
  perform 1 from app.groups where id = p_group for update;
  fresh := app.group_put(p_group, me, p_ids);
  if cardinality(fresh) = 0 then return; end if;
  insert into app.group_messages (group_id, text)
    select p_group, string_agg(p.name, '・' order by array_position(fresh, p.id)) || 'が入りました' from app.profiles p where p.id = any (fresh);
  perform app.nudge(app.group_ids(p_group), 'state');
end $$;

create function public.rename_group(p_group uuid, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_group(p_group);
begin
  if btrim(p_name) = '' then raise exception 'empty'; end if;
  update app.groups set name = btrim(p_name) where id = p_group and name <> btrim(p_name);
  if not found then return; end if;
  insert into app.group_messages (group_id, text) values (p_group, 'グループの名前が「' || btrim(p_name) || '」になりました');
  perform app.nudge(app.group_ids(p_group), 'state');
end $$;

create function public.leave_group(p_group uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_group(p_group);
begin
  perform pg_advisory_xact_lock(76011);
  -- 遠隔リンクの途中なら、そこからも抜ける
  if exists (select 1 from app.link_members m join app.link_sessions s on s.id = m.session_id where m.user_id = me and s.group_id = p_group) then perform public.link_leave(); end if;
  insert into app.group_messages (group_id, text) select p_group, name || 'が抜けました' from app.profiles where id = me;
  delete from app.group_members where group_id = p_group and user_id = me;
end $$;

-- 通知に出す名前。名前がないグループは、メンバーの名前をならべる
create function app.group_label(g uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(x.name, ''), (select string_agg(p.name, '・' order by m.joined_at, p.id) from app.group_members m join app.profiles p on p.id = m.user_id where m.group_id = g))
  from app.groups x where x.id = g;
$$;

create function public.send_group_message(p_group uuid, p_text text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_group(p_group);
begin
  insert into app.group_messages (group_id, from_id, text) values (p_group, me, btrim(p_text));
  perform app.nudge(app.group_ids(p_group), 'state');
  perform app.tell_chat(array_remove(app.group_ids(p_group), me), me, btrim(p_text), p_group, app.group_label(p_group));
end $$;

-- ---------- グループの遠隔リンク ----------
-- まだ出られる呼び出し（app.open_calls のグループ版）。撮りはじめたら出られない
create function app.open_group_calls(me uuid) returns table (id uuid, session_id uuid, group_id uuid, from_id uuid, here boolean)
language sql volatile security definer set search_path = '' as $$
  select c.id, c.session_id, c.group_id, c.from_id, app.is_here(m.seen_at)
  from app.remote_calls c join app.link_members m on m.session_id = c.session_id and m.user_id = c.from_id
    join app.link_sessions s on s.id = c.session_id
  where c.to_id = me and c.group_id is not null and c.status = 'calling' and m.seen_at > clock_timestamp() - interval '10 minutes'
    and s.shoot_at is null and s.post_id is null and app.in_group(c.group_id, me)
    and not exists (select 1 from app.link_members x where x.session_id = s.id and app.blocked(x.user_id, me))
  order by c.created_at desc;
$$;

-- 今このグループで、だれかが画面を開いて待っている集まり。mine=自分が呼んだ・呼ばれた集まりで、まだ撮っていない（入り直せる）
create function app.group_session(g uuid, me uuid) returns table (id uuid, mine boolean)
language sql volatile security definer set search_path = '' as $$
  select s.id, s.shoot_at is null and exists (select 1 from app.remote_calls c where c.session_id = s.id and me in (c.from_id, c.to_id))
      and not exists (select 1 from app.link_members x where x.session_id = s.id and app.blocked(x.user_id, me))
  from app.link_sessions s
  where s.group_id = g and s.post_id is null and exists (select 1 from app.link_members m where m.session_id = s.id and m.user_id <> me and app.is_here(m.seen_at))
  order by 2 desc, s.created_at desc limit 1;
$$;

create function app.group_shot_today(g uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from app.posts where group_id = g and (created_at at time zone 'Asia/Tokyo')::date = app.today());
$$;

-- 呼ばれた集まりに入る
create function app.group_enter(s uuid, me uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from app.link_members where user_id = me and session_id = s) then
    perform public.link_leave();
    insert into app.link_members (user_id, session_id, seen_at) values (me, s, clock_timestamp());
    update app.remote_calls set status = 'answered' where session_id = s and to_id = me;
    perform app.link_changed(s);
    perform app.nudge(array[me], 'call');
  end if;
  return public.remote_beat();
end $$;

-- 呼ぶ。もうだれかが呼んでいて、自分も呼ばれていたら、その集まりに入る
create function public.group_call(p_group uuid, p_ids uuid[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_group(p_group); now_on record; ids uuid[]; s uuid;
begin
  perform pg_advisory_xact_lock(76011);
  if app.group_shot_today(p_group) then raise exception 'remote_group_today'; end if;
  select * into now_on from app.group_session(p_group, me);
  if now_on.mine then return app.group_enter(now_on.id, me); end if;
  if now_on.id is not null then raise exception 'group_busy'; end if;
  ids := array(select distinct x from unnest(p_ids) x where x <> me and app.in_group(p_group, x) and app.are_friends(me, x)
    and not app.blocked(me, x) and app.remote_block(me, x) is distinct from 'meet');
  if cardinality(ids) < 2 then raise exception 'remote_few'; end if;
  s := (public.link_start() ->> 'id')::uuid;
  update app.link_sessions set group_id = p_group where id = s;
  update app.link_members set seen_at = clock_timestamp() where user_id = me;
  insert into app.remote_calls (session_id, group_id, from_id, to_id) select s, p_group, me, x from unnest(ids) x;
  perform app.nudge(ids, 'call');
  return public.remote_beat();
end $$;

-- 出る・今は出られない
create function public.group_answer(p_call uuid, p_ok boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me(); c record;
begin
  perform pg_advisory_xact_lock(76011);
  select * into c from app.open_group_calls(me) o where o.id = p_call;
  if c.id is null then raise exception 'call_ended'; end if;
  if not p_ok then
    update app.remote_calls set status = 'declined' where id = p_call;
    perform app.nudge(app.link_ids(c.session_id), 'link');
    perform app.nudge(array[me], 'call');
    return null;
  end if;
  if app.group_shot_today(c.group_id) then raise exception 'remote_group_today'; end if;
  return app.group_enter(c.session_id, me);
end $$;

-- 画面に出すグループのこと全部
create function public.group_state() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := auth.uid(); gs uuid[];
begin
  gs := array(select group_id from app.group_members where user_id = me);
  return jsonb_build_object(
    -- today=今日はもう遠隔リンクで撮った、open=今だれかが待っていて、自分も入れる
    'groups', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'members', to_jsonb(array_remove(app.group_ids(g.id), me)),
        'today', app.group_shot_today(g.id), 'open', coalesce((select x.mine from app.group_session(g.id, me) x), false))
        order by coalesce((select max(m.created_at) from app.group_messages m where m.group_id = g.id), g.created_at) desc)
      from app.groups g where g.id = any (gs)), '[]'::jsonb),
    -- 友達でないメンバーと、抜けた人（発言が残っている人）
    'people', coalesce((select jsonb_agg(app.person(p, false)) from app.profiles p where p.id <> me and not app.are_friends(p.id, me)
      and (exists (select 1 from app.group_members m where m.user_id = p.id and m.group_id = any (gs))
        or exists (select 1 from app.group_messages m where m.from_id = p.id and m.group_id = any (gs)))), '[]'::jsonb),
    'messages', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'group', m.group_id, 'from', m.from_id, 'text', m.text, 'at', m.created_at) order by m.created_at)
      from app.group_members i cross join lateral (
        select * from app.group_messages x where x.group_id = i.group_id and x.created_at >= i.joined_at
          and (x.from_id is null or not app.blocked(x.from_id, me)) order by x.created_at desc limit 50) m
      where i.user_id = me), '[]'::jsonb),
    'calls', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'group', c.group_id, 'from', c.from_id, 'here', c.here)) from app.open_group_calls(me) c), '[]'::jsonb),
    'missed', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'group', c.group_id, 'from', c.from_id, 'at', c.created_at) order by c.created_at desc)
      from app.remote_calls c where c.to_id = me and c.group_id = any (gs) and c.status = 'calling' and c.created_at > now() - interval '3 days'
        and not app.blocked(c.from_id, me) and not exists (select 1 from app.open_group_calls(me) o where o.id = c.id)), '[]'::jsonb));
end $$;

-- ---------- 1対1の遠隔リンクの関数のうち、グループで変わるところ ----------
-- グループで撮った分は、1対1の1日1回に数えない
create or replace function app.remote_block(x uuid, y uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when not exists (select 1 from app.posts p join app.post_people a on a.post_id = p.id and a.user_id = x
      join app.post_people b on b.post_id = p.id and b.user_id = y where not p.remote) then 'meet'
    when exists (select 1 from app.posts p join app.post_people a on a.post_id = p.id and a.user_id = x
      join app.post_people b on b.post_id = p.id and b.user_id = y
      where p.remote and p.group_id is null and (p.created_at at time zone 'Asia/Tokyo')::date = app.today()) then 'today'
  end;
$$;

-- グループからの呼び出しは group_state で届ける（前の版のアプリには出さない）
create or replace function app.open_calls(me uuid) returns table (id uuid, session_id uuid, from_id uuid, here boolean)
language sql volatile security definer set search_path = '' as $$
  select c.id, c.session_id, c.from_id, app.is_here(m.seen_at)
  from app.remote_calls c join app.link_members m on m.session_id = c.session_id and m.user_id = c.from_id
  where c.to_id = me and c.group_id is null and c.status = 'calling' and m.seen_at > clock_timestamp() - interval '10 minutes'
    and app.are_friends(c.from_id, me)
  order by c.created_at desc;
$$;

create or replace function public.remote_state() returns jsonb
language sql volatile security definer set search_path = '' as $$
  select jsonb_build_object(
    'block', coalesce((select jsonb_object_agg(f, app.remote_block(auth.uid(), f)) from app.friend_ids(auth.uid()) f), '{}'::jsonb),
    'calls', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'from', c.from_id, 'here', c.here)) from app.open_calls(auth.uid()) c), '[]'::jsonb),
    'missed', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'from', c.from_id, 'at', c.created_at) order by c.created_at desc)
      from app.remote_calls c where c.to_id = auth.uid() and c.group_id is null and c.status = 'calling' and c.created_at > now() - interval '3 days'
        and app.are_friends(c.from_id, c.to_id) and not exists (select 1 from app.open_calls(auth.uid()) o where o.id = c.id)), '[]'::jsonb),
    'posts', coalesce((select jsonb_agg(p.id) from app.posts p where p.remote
      and (exists (select 1 from app.post_people pp where pp.post_id = p.id and pp.user_id = auth.uid()) or p.created_at > now() - interval '36 hours')
      and app.can_see_post(p.id, auth.uid())), '[]'::jsonb));
$$;

create or replace function public.remote_beat() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := auth.uid(); s app.link_sessions; c app.remote_calls; was timestamptz; other uuid; ringing uuid[]; away uuid[];
begin
  select x.* into s from app.link_sessions x join app.link_members m on m.session_id = x.id where m.user_id = me;
  select r.* into c from app.remote_calls r where r.session_id = s.id limit 1;
  if c.id is null then return null; end if;
  select seen_at into was from app.link_members where user_id = me;
  update app.link_members set seen_at = clock_timestamp() where user_id = me;
  if c.group_id is not null then
    -- 呼んだ人が抜けたら、まだ出ていない人はもう入れない
    ringing := array(select r.to_id from app.remote_calls r join app.link_members f on f.session_id = r.session_id and f.user_id = r.from_id
      where r.session_id = s.id and r.status = 'calling' and s.shoot_at is null);
    away := array(select user_id from app.link_members where session_id = s.id and not app.is_here(seen_at));
    if not app.is_here(was) then
      perform app.nudge(array_remove(app.link_ids(s.id), me), 'link');
      if c.from_id = me then perform app.nudge(ringing, 'call'); end if;
    end if;
    return public.link_state() || jsonb_build_object('call', jsonb_build_object('group', c.group_id, 'here', cardinality(away) = 0, 'away', to_jsonb(away), 'ringing', to_jsonb(ringing),
      'status', case when cardinality(ringing) > 0 then 'calling' when exists (select 1 from app.remote_calls where session_id = s.id and status = 'answered') then 'answered' else 'declined' end));
  end if;
  other := case when c.from_id = me then c.to_id else c.from_id end;
  -- 閉じていた画面に戻ってきた
  if not app.is_here(was) then perform app.nudge(array[other], case when c.status = 'calling' then 'call' else 'link' end); end if;
  return public.link_state() || jsonb_build_object('call', jsonb_build_object('status', c.status, 'other', other,
    'here', coalesce((select app.is_here(m.seen_at) from app.link_members m where m.user_id = other and m.session_id = c.session_id), false)));
end $$;

-- やめたら、呼ばれていた人（グループでは何人も）の画面からも消す
create or replace function public.link_leave() returns void
language plpgsql security definer set search_path = '' as $$
declare s uuid; callees uuid[];
begin
  delete from app.link_members where user_id = auth.uid() returning session_id into s;
  if s is null then return; end if;
  callees := array(select to_id from app.remote_calls where session_id = s and status = 'calling' and from_id = auth.uid());
  if exists (select 1 from app.link_members where session_id = s) then
    if exists (select 1 from app.link_sessions where id = s and post_id is null) then perform app.link_changed(s); end if;
  else
    delete from app.link_sessions where id = s;
  end if;
  perform app.nudge(callees, 'call');
end $$;

-- 前と違うのは、グループの遠隔リンクなら posts.group_id を入れて、グループのチャットに残すところだけ
create or replace function public.link_post(p_title text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me(); s app.link_sessions; n int; got int; ids uuid[]; i int; j int; new_id uuid; far boolean;
begin
  perform pg_advisory_xact_lock(76011);
  select x.* into s from app.link_sessions x join app.link_members m on m.session_id = x.id where m.user_id = me;
  if s.id is null then raise exception 'no_link'; end if;
  -- ほかの人が先に投稿していたら、自分のタイトルだけ付ける
  if s.post_id is not null then
    update app.post_people set title = btrim(p_title) where post_id = s.post_id and user_id = me;
    perform app.nudge(app.post_audience(s.post_id), 'state');
    return public.link_state();
  end if;
  select count(*), count(*) filter (where photo_take = s.take) into n, got from app.link_members where session_id = s.id;
  if s.take = 0 or got < 2 or (got < n and s.shoot_at > now() - interval '15 seconds') then raise exception 'not_ready'; end if;
  far := s.group_id is not null or exists (select 1 from app.remote_calls where session_id = s.id);
  insert into app.posts (remote, group_id) values (far, s.group_id) returning id into new_id;
  insert into app.post_people (post_id, user_id, pos, photo, back, title)
    select new_id, user_id, row_number() over (order by joined_at),
      case when photo_take = s.take then case when s.film then coalesce(film, photo) else photo end end,
      case when photo_take = s.take then case when s.film then coalesce(film_back, back) else back end end,
      case when user_id = me then btrim(p_title) else '' end
    from app.link_members where session_id = s.id;
  update app.link_sessions set post_id = new_id where id = s.id;
  ids := app.link_ids(s.id);
  if s.group_id is not null then
    insert into app.group_messages (group_id, from_id, text) values (s.group_id, me, '🔗 ' || got || '人で遠隔リンクして撮りました');
    perform app.nudge(app.group_ids(s.group_id), 'state');
  elsif far then
    -- 遠隔は、もう友達の人としかできない。撮っている間に友達をやめていたら、友達には戻さない
    insert into app.messages (from_id, to_id, text)
      select me, x, '🔗 遠隔リンクして撮りました' from unnest(ids) x where x <> me and app.are_friends(me, x);
  else
    for i in 1 .. n loop
      for j in i + 1 .. n loop perform app.befriend(ids[i], ids[j]); end loop;
    end loop;
  end if;
  perform app.nudge(ids, 'link');
  perform app.nudge(app.post_audience(new_id), 'state');
  return public.link_state();
end $$;

revoke all on function app.in_group(uuid, uuid), app.group_ids(uuid), app.need_group(uuid), app.group_left(), app.group_put(uuid, uuid, uuid[]), app.group_label(uuid),
  app.open_group_calls(uuid), app.group_session(uuid, uuid), app.group_shot_today(uuid), app.group_enter(uuid, uuid),
  public.create_group(text, uuid[]), public.add_group_members(uuid, uuid[]), public.rename_group(uuid, text), public.leave_group(uuid), public.send_group_message(uuid, text),
  public.group_call(uuid, uuid[]), public.group_answer(uuid, boolean), public.group_state() from public, anon, authenticated;
grant execute on function public.create_group(text, uuid[]), public.add_group_members(uuid, uuid[]), public.rename_group(uuid, text), public.leave_group(uuid), public.send_group_message(uuid, text),
  public.group_call(uuid, uuid[]), public.group_answer(uuid, boolean), public.group_state() to authenticated;
