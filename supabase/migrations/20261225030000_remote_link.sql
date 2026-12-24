-- 遠隔リンク（声なし・写真だけ）: 会って1回リンクした友達を、チャットから電話みたいに呼んで、離れたまま同時に撮る。
-- 撮るところは会ってするリンクと同じ集まり（link_sessions）を使う。ここに足すのは「呼ぶ・出る」と「相手の画面が開いているか」。
-- 遠隔で撮った投稿は posts.remote。リンク回数には数えない。同じ人とは1日1回まで（投稿したら数える）
alter table app.posts add column remote boolean not null default false;
-- 遠隔リンクの間、画面を開いていると数秒ごとに新しくなる
alter table app.link_members add column seen_at timestamptz;

-- 呼んだ記録。集まりがなくなっても、出られなかった呼び出しはお知らせに出す
create table app.remote_calls (
  id uuid primary key default gen_random_uuid(),
  session_id uuid unique references app.link_sessions on delete set null,
  from_id uuid not null references app.profiles on delete cascade,
  to_id uuid not null references app.profiles on delete cascade,
  status text not null default 'calling' check (status in ('calling', 'answered', 'declined')),
  created_at timestamptz not null default now(),
  check (from_id <> to_id)
);
create index on app.remote_calls (to_id, created_at);
create index on app.remote_calls (from_id);

-- 遠隔リンクできない理由。'meet'=まだ会ってリンクしていない、'today'=今日はもう撮った、null=できる
create function app.remote_block(x uuid, y uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when not exists (select 1 from app.posts p join app.post_people a on a.post_id = p.id and a.user_id = x
      join app.post_people b on b.post_id = p.id and b.user_id = y where not p.remote) then 'meet'
    when exists (select 1 from app.posts p join app.post_people a on a.post_id = p.id and a.user_id = x
      join app.post_people b on b.post_id = p.id and b.user_id = y
      where p.remote and (p.created_at at time zone 'Asia/Tokyo')::date = app.today()) then 'today'
  end;
$$;

create function app.is_here(seen timestamptz) returns boolean
language sql volatile set search_path = '' as $$ select coalesce(seen > clock_timestamp() - interval '12 seconds', false); $$;

-- まだ出られる呼び出し: 呼んだ人がやめていなくて、最後に画面を開いていたのが10分以内
create function app.open_calls(me uuid) returns table (id uuid, session_id uuid, from_id uuid, here boolean)
language sql volatile security definer set search_path = '' as $$
  select c.id, c.session_id, c.from_id, app.is_here(m.seen_at)
  from app.remote_calls c join app.link_members m on m.session_id = c.session_id and m.user_id = c.from_id
  where c.to_id = me and c.status = 'calling' and m.seen_at > clock_timestamp() - interval '10 minutes'
    and app.are_friends(c.from_id, me)
  order by c.created_at desc;
$$;

-- 画面に出す遠隔リンクのこと全部（投稿そのものは linx_state で届く）
create function public.remote_state() returns jsonb
language sql volatile security definer set search_path = '' as $$
  select jsonb_build_object(
    'block', coalesce((select jsonb_object_agg(f, app.remote_block(auth.uid(), f)) from app.friend_ids(auth.uid()) f), '{}'::jsonb),
    'calls', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'from', c.from_id, 'here', c.here)) from app.open_calls(auth.uid()) c), '[]'::jsonb),
    'missed', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'from', c.from_id, 'at', c.created_at) order by c.created_at desc)
      from app.remote_calls c where c.to_id = auth.uid() and c.status = 'calling' and c.created_at > now() - interval '3 days'
        and app.are_friends(c.from_id, c.to_id) and not exists (select 1 from app.open_calls(auth.uid()) o where o.id = c.id)), '[]'::jsonb),
    'posts', coalesce((select jsonb_agg(p.id) from app.posts p where p.remote
      and (exists (select 1 from app.post_people pp where pp.post_id = p.id and pp.user_id = auth.uid()) or p.created_at > now() - interval '36 hours')
      and app.can_see_post(p.id, auth.uid())), '[]'::jsonb));
$$;

-- 遠隔リンクの画面を開いている間、数秒ごとに呼ぶ。相手が閉じたり戻ったりしたのが、おたがいに分かる
create function public.remote_beat() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := auth.uid(); c app.remote_calls; was timestamptz; other uuid;
begin
  select r.*  into c from app.remote_calls r join app.link_members m on m.session_id = r.session_id where m.user_id = me;
  if c.id is null then return null; end if;
  other := case when c.from_id = me then c.to_id else c.from_id end;
  select seen_at into was from app.link_members where user_id = me;
  update app.link_members set seen_at = clock_timestamp() where user_id = me;
  -- 閉じていた画面に戻ってきた
  if not app.is_here(was) then perform app.nudge(array[other], case when c.status = 'calling' then 'call' else 'link' end); end if;
  return public.link_state() || jsonb_build_object('call', jsonb_build_object('status', c.status, 'other', other,
    'here', coalesce((select app.is_here(m.seen_at) from app.link_members m where m.user_id = other and m.session_id = c.session_id), false)));
end $$;

-- 呼ぶ。ちょうど相手からも呼ばれていたら、その呼び出しに出る
create function public.remote_call(p_to uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me(); why text; back uuid; s uuid; c text;
begin
  perform pg_advisory_xact_lock(76011);
  if not app.are_friends(me, p_to) or app.blocked(me, p_to) then raise exception 'not_friends'; end if;
  why := app.remote_block(me, p_to);
  if why is not null then raise exception 'remote_%', why; end if;
  select o.id into back from app.open_calls(me) o where o.from_id = p_to limit 1;
  if back is not null then return public.remote_answer(back, true); end if;
  s := (public.link_start() ->> 'id')::uuid;
  update app.link_members set seen_at = clock_timestamp() where user_id = me;
  insert into app.remote_calls (session_id, from_id, to_id) values (s, me, p_to);
  perform app.nudge(array[p_to], 'call');
  return public.remote_beat();
end $$;

-- 出る・今は出られない
create function public.remote_answer(p_call uuid, p_ok boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me(); s uuid; f uuid; why text;
begin
  perform pg_advisory_xact_lock(76011);
  select o.session_id, o.from_id into s, f from app.open_calls(me) o where o.id = p_call;
  if s is null then raise exception 'call_ended'; end if;
  if not p_ok then
    update app.remote_calls set status = 'declined' where id = p_call;
    perform app.nudge(array[f], 'link');
    perform app.nudge(array[me], 'call');
    return null;
  end if;
  why := app.remote_block(me, f);
  if why is not null then raise exception 'remote_%', why; end if;
  perform public.link_leave();
  insert into app.link_members (user_id, session_id, seen_at) values (me, s, clock_timestamp());
  update app.remote_calls set status = 'answered' where id = p_call;
  perform app.link_changed(s);
  perform app.nudge(array[me], 'call');
  return public.remote_beat();
end $$;

-- ---------- 会ってするリンクの関数のうち、遠隔で変わるところ ----------
-- やめたら、呼ばれていた人の画面からも消す
create or replace function public.link_leave() returns void
language plpgsql security definer set search_path = '' as $$
declare s uuid; callee uuid;
begin
  delete from app.link_members where user_id = auth.uid() returning session_id into s;
  if s is null then return; end if;
  if exists (select 1 from app.link_members where session_id = s) then
    if exists (select 1 from app.link_sessions where id = s and post_id is null) then perform app.link_changed(s); end if;
  else
    select to_id into callee from app.remote_calls where session_id = s and status = 'calling';
    delete from app.link_sessions where id = s;
    if callee is not null then perform app.nudge(array[callee], 'call'); end if;
  end if;
end $$;

-- 遠隔リンクの集まりには、振っても番号でも入れない
create or replace function app.link_merge(a uuid, b uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if a = b then return true; end if;
  if exists (select 1 from app.remote_calls where session_id in (a, b)) then return false; end if;
  if exists (select 1 from app.link_sessions where id in (a, b) and (shoot_at is not null or post_id is not null)) then return false; end if;
  if exists (select 1 from app.link_members x, app.link_members y where x.session_id = a and y.session_id = b and app.blocked(x.user_id, y.user_id)) then return false; end if;
  update app.link_members set session_id = a, joined_at = clock_timestamp() where session_id = b;
  delete from app.link_sessions where id = b;
  perform app.link_changed(a);
  return true;
end $$;

-- 遠隔で撮った投稿には印を付けて、2人のチャットにも残す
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
  far := exists (select 1 from app.remote_calls where session_id = s.id);
  insert into app.posts (remote) values (far) returning id into new_id;
  insert into app.post_people (post_id, user_id, pos, photo, back, title)
    select new_id, user_id, row_number() over (order by joined_at), case when photo_take = s.take then photo end, case when photo_take = s.take then back end,
      case when user_id = me then btrim(p_title) else '' end
    from app.link_members where session_id = s.id;
  update app.link_sessions set post_id = new_id where id = s.id;
  ids := app.link_ids(s.id);
  if far then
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

revoke all on function app.remote_block(uuid, uuid), app.is_here(timestamptz), app.open_calls(uuid),
  public.remote_state(), public.remote_beat(), public.remote_call(uuid), public.remote_answer(uuid, boolean) from public, anon;
grant execute on function public.remote_state(), public.remote_beat(), public.remote_call(uuid), public.remote_answer(uuid, boolean) to authenticated;
