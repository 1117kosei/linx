-- 今日のタイトルを、写っている人がそれぞれ付けられるようにする
alter table app.post_people add column title text not null default '' check (char_length(title) <= 30);

-- 今までの投稿は、みんなで1つだったタイトルを全員に写す（app.posts.title はもう使わない）
update app.post_people pp set title = p.title from app.posts p where p.id = pp.post_id;

create or replace function public.linx_state() returns jsonb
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
          select jsonb_agg(jsonb_build_object('id', po.id, 'at', po.created_at,
            'title', (select pp.title from app.post_people pp where pp.post_id = po.id and pp.user_id = q.id),
            'photos', (select jsonb_agg(pp.photo order by pp.pos) from app.post_people pp where pp.post_id = po.id and pp.photo is not null)) order by k.n)
          from unnest(q.pins) with ordinality k(pid, n) join app.posts po on po.id = k.pid where app.can_see_post(po.id, me)), '[]'::jsonb))
        order by f.created_at)
      from app.friends f join app.profiles q on q.id = case when f.a = me then f.b else f.a end where me in (f.a, f.b)), '[]'::jsonb),
    'people', coalesce((select jsonb_agg(app.person(q, false)) from app.profiles q where q.id = any (others)), '[]'::jsonb),
    'requests', coalesce((select jsonb_agg(app.person(q, false) || jsonb_build_object('at', r.created_at) order by r.created_at desc)
      from app.requests r join app.profiles q on q.id = r.from_id where r.to_id = me), '[]'::jsonb),
    'posts', coalesce((
      select jsonb_agg(jsonb_build_object('id', po.id, 'at', po.created_at,
        'people', (select jsonb_agg(jsonb_build_object('id', pp.user_id, 'photo', pp.photo, 'title', pp.title) order by pp.pos) from app.post_people pp where pp.post_id = po.id),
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

create or replace function public.link_state() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('now', clock_timestamp(), 'id', s.id, 'code', s.code, 'take', s.take, 'shootAt', s.shoot_at, 'postId', s.post_id,
    'people', case when s.post_id is null then
      (select jsonb_agg(app.person(p, false) || jsonb_build_object('ready', m.ready, 'shot', case when m.photo_take = s.take then m.photo end) order by m.joined_at)
        from app.link_members m join app.profiles p on p.id = m.user_id where m.session_id = s.id)
    else
      -- 投稿したあとは、先に閉じた人も入れて、投稿に写っている全員
      (select jsonb_agg(app.person(p, false) || jsonb_build_object('ready', true, 'shot', pp.photo) order by pp.pos)
        from app.post_people pp join app.profiles p on p.id = pp.user_id where pp.post_id = s.post_id)
    end)
  from app.link_members x join app.link_sessions s on s.id = x.session_id where x.user_id = auth.uid();
$$;

-- 全員の今日の投稿にする。いっしょに撮った人どうしは、ここで友達になる
create or replace function public.link_post(p_title text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me(); s app.link_sessions; n int; got int; ids uuid[]; i int; j int; new_id uuid;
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
  if s.take = 0 or got < 2 or (got < n and s.shoot_at > now() - interval '10 seconds') then raise exception 'not_ready'; end if;
  insert into app.posts default values returning id into new_id;
  insert into app.post_people (post_id, user_id, pos, photo, title)
    select new_id, user_id, row_number() over (order by joined_at), case when photo_take = s.take then photo end,
      case when user_id = me then btrim(p_title) else '' end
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
