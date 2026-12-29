-- 誕生日の寄せ書きに、ふたりで撮った思い出の写真を6枚まで添えられるようにし、言葉も200文字まで書けるようにする。
-- 写真が見えるのは、誕生日の本人と書いた人だけ。投稿が消えたら、アプリでは出ないだけで言葉は残る
alter table app.wishes add column post_ids uuid[] not null default '{}' check (cardinality(post_ids) <= 6);
alter table app.wishes drop constraint wishes_text_check;
alter table app.wishes add constraint wishes_text_check check (char_length(btrim(text)) between 1 and 200);

-- 前の版を開いたままの人は p_posts なしで呼ぶので、なくてもよい
drop function public.add_wish(uuid, text, text);
create function public.add_wish(p_to uuid, p_stamp text, p_text text, p_posts uuid[] default '{}') returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me(); d date;
begin
  if not app.are_friends(me, p_to) then raise exception 'not_friends'; end if;
  -- 添えられるのは、2人とも写っていて、どちらも消していない投稿だけ
  if exists (select 1 from unnest(p_posts) x where (select count(*) from app.post_people where post_id = x and user_id in (me, p_to) and not gone) <> 2) then raise exception 'not_found'; end if;
  select app.next_birthday(month, day) into d from app.profiles where id = p_to;
  insert into app.wishes (from_id, to_id, stamp, text, deliver_on, post_ids) values (me, p_to, p_stamp, btrim(p_text), d, coalesce(p_posts, '{}'))
  on conflict (from_id, to_id, deliver_on) do update set stamp = excluded.stamp, text = excluded.text, post_ids = excluded.post_ids;
  if d = app.today() then
    perform app.nudge(array(select app.friend_ids(p_to)) || p_to, 'state');
  end if;
end $$;
revoke all on function public.add_wish(uuid, text, text, uuid[]) from public, anon;
grant execute on function public.add_wish(uuid, text, text, uuid[]) to authenticated;

-- 誕生日の人が、友達と撮った写真を何枚かまとめて1人で出す投稿（アルバム）。album=まとめた投稿の id（見せる順）。
-- 写っている人（post_people）は出した人だけで、photo は空。友達は「いっしょに撮った」ことにならないので、リンク回数やつつくには数えない
alter table app.posts add column album uuid[] not null default '{}' check (cardinality(album) <= 10);
create index on app.posts using gin (album);

-- アルバムの中のこの1枚を、x が見てよいか。出した人がまだ持っていて、写っている人とブロックの関係がないものだけ
create function app.can_see_album(owner uuid, p uuid, x uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from app.post_people where post_id = p and user_id = owner and not gone)
    and not exists (select 1 from app.post_people where post_id = p and app.blocked(user_id, x));
$$;

create or replace function app.can_see_photo(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select path like 'avatar/%'
    or path like 'link/%/' || auth.uid() || '/%'
    or exists (select 1 from app.link_members m where m.user_id = auth.uid() and path like 'link/' || m.session_id || '/%')
    or exists (select 1 from app.post_people pp where pp.photo = path and app.can_see_post(pp.post_id, auth.uid()))
    or exists (select 1 from app.post_people pp where pp.back = path and app.can_see_post(pp.post_id, auth.uid())
      and (app.back_open(auth.uid(), pp.user_id) or exists (select 1 from app.post_people i where i.post_id = pp.post_id and i.user_id = auth.uid())))
    or exists (select 1 from app.post_people pp join app.posts a on a.album @> array[pp.post_id] join app.post_people o on o.post_id = a.id
      where pp.photo = path and app.can_see_post(a.id, auth.uid()) and app.can_see_album(o.user_id, pp.post_id, auth.uid()));
$$;

-- アルバムを出しただけでは「今日撮った」にならない
create or replace function app.shot_today(x uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from app.post_people pp join app.posts p on p.id = pp.post_id
    where pp.user_id = x and not pp.gone and p.album = '{}' and (p.created_at at time zone 'Asia/Tokyo')::date = app.today());
$$;

-- 出せるのは自分の誕生日の日だけで、1日1つ。まとめられるのは、自分が写っていて消していない投稿
create function public.post_album(p_posts uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me(); new_id uuid;
begin
  perform pg_advisory_xact_lock(76011);
  if not exists (select 1 from app.profiles where id = me and app.next_birthday(month, day) = app.today()) then raise exception 'not_birthday'; end if;
  if exists (select 1 from app.posts p join app.post_people pp on pp.post_id = p.id and pp.user_id = me
    where p.album <> '{}' and (p.created_at at time zone 'Asia/Tokyo')::date = app.today()) then raise exception 'done'; end if;
  if coalesce(cardinality(p_posts), 0) = 0 or exists (select 1 from unnest(p_posts) x where not exists (
    select 1 from app.post_people pp join app.posts p on p.id = pp.post_id where pp.post_id = x and pp.user_id = me and not pp.gone and p.album = '{}')) then raise exception 'not_found'; end if;
  insert into app.posts (album) values (p_posts) returning id into new_id;
  insert into app.post_people (post_id, user_id, pos) values (new_id, me, 0);
  perform app.nudge(app.post_audience(new_id), 'state');
end $$;
revoke all on function app.can_see_album(uuid, uuid, uuid), public.post_album(uuid[]) from public, anon;
grant execute on function public.post_album(uuid[]) to authenticated;

-- 前と違うのは 'wishes' の 'posts' と、'posts' の 'album'（と、その写真に写っている人を 'people' に入れること）だけ
create or replace function public.linx_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  fs uuid[];
  seen uuid[];
  others uuid[];
  mine uuid[];
  lit uuid[];
  out jsonb;
begin
  if not exists (select 1 from app.profiles where id = me) then return null; end if;
  fs := array(select app.friend_ids(me));
  -- 自分が写っている投稿は全部、友達のは最近のものだけ（「今日」かどうかはスマホの時計で決める）
  seen := array(
    (select p.id from app.posts p join app.post_people pp on pp.post_id = p.id and pp.user_id = me and not pp.gone order by p.created_at desc limit 400)
    union
    (select p.id from app.posts p where p.created_at > now() - interval '36 hours' and app.can_see_post(p.id, me) order by p.created_at desc limit 200)
  );
  mine := array(select post_id from app.post_people where user_id = me and post_id = any (seen));
  -- 内カメでいっしょに撮ったことがある人（app.back_open と同じ条件）
  lit := array(select distinct b.user_id from app.post_people a join app.post_people b on b.post_id = a.post_id
    where a.user_id = me and not a.gone and a.back is not null and b.back is not null);
  others := array(
    select x from (
      select user_id as x from app.post_people where post_id = any (seen)
      union select pp.user_id from app.posts a cross join unnest(a.album) k join app.post_people pp on pp.post_id = k where a.id = any (seen)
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
        'album', coalesce((select jsonb_agg((select jsonb_agg(jsonb_build_object('id', pp.user_id, 'photo', pp.photo) order by pp.user_id <> o.user_id, pp.pos) from app.post_people pp where pp.post_id = k.pid) order by k.n)
          from unnest(po.album) with ordinality k(pid, n) join app.post_people o on o.post_id = po.id where app.can_see_album(o.user_id, k.pid, me)), '[]'::jsonb),
        'people', (select jsonb_agg(jsonb_build_object('id', pp.user_id, 'photo', pp.photo, 'back', case when po.id = any (mine) or pp.user_id = any (lit) then pp.back end,
            'locked', pp.back is not null and not (po.id = any (mine) or pp.user_id = any (lit)), 'title', pp.title, 'gone', pp.gone) order by pp.pos) from app.post_people pp where pp.post_id = po.id),
        -- 反応（誕生日の数字）は、写っている人だけが全部見られる。ほかの人には自分のだけで、人数も渡さない。
        -- 数字を送るのは、写っている人に自分の誕生日を見せること。友達でなくても、その人の分だけ月日を渡す（前のハートと星では渡さない）
        'reactions', coalesce((select jsonb_agg(jsonb_build_object('shape', r.shape, 'at', r.created_at, 'who', r.user_id, 'x', r.x, 'y', r.y)
            || case when r.shape = 'birth' then (select jsonb_build_object('month', q.month, 'day', q.day) from app.profiles q where q.id = r.user_id) else '{}'::jsonb end order by r.created_at)
          from app.reactions r where r.post_id = po.id and (r.user_id = me or (po.id = any (mine) and not app.blocked(r.user_id, me)))), '[]'::jsonb),
        'comments', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'who', c.user_id, 'text', c.text, 'at', c.created_at) order by c.created_at)
          from app.comments c where c.post_id = po.id and not app.blocked(c.user_id, me)), '[]'::jsonb)
      ) order by po.created_at desc) from app.posts po where po.id = any (seen)), '[]'::jsonb),
    'messages', coalesce((
      select jsonb_agg(jsonb_build_object('id', m.id, 'from', m.from_id, 'to', m.to_id, 'text', m.text, 'at', m.created_at) order by m.created_at)
      from unnest(fs) f cross join lateral (
        select * from app.messages x where (x.from_id = me and x.to_id = f) or (x.from_id = f and x.to_id = me) order by x.created_at desc limit 50) m), '[]'::jsonb),
    'wishes', coalesce((
      select jsonb_agg(jsonb_build_object('id', w.id, 'from', w.from_id, 'to', w.to_id, 'stamp', w.stamp, 'text', w.text, 'at', greatest(w.created_at, w.deliver_on::timestamp at time zone 'Asia/Tokyo'),
          'posts', case when me in (w.from_id, w.to_id) then to_jsonb(w.post_ids) else '[]'::jsonb end) order by w.created_at desc)
      from app.wishes w
      where w.deliver_on > app.today() - 330 and not app.blocked(w.from_id, me)
        and (w.from_id = me or (w.deliver_on <= app.today() and (w.to_id = me or w.to_id = any (fs))))), '[]'::jsonb),
    'annivs', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'who', a.user_id, 'title', a.title, 'month', a.month, 'day', a.day, 'emoji', a.emoji))
      from app.annivs a where a.user_id = me or a.user_id = any (fs)), '[]'::jsonb)
  ) into out from app.profiles p where p.id = me;
  return out;
end $$;
