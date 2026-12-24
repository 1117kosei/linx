-- 友達の裏（内カメ）は、内カメでいっしょに撮ったことがある人の分だけ見られる。自分が写っている投稿の裏は、いつでも全員分見られる。
-- 写真の場所（パス）を渡さないだけでなく、写真そのものも開けないようにする
create function app.back_open(me uuid, who uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from app.post_people a join app.post_people b on b.post_id = a.post_id
    where a.user_id = me and not a.gone and a.back is not null and b.user_id = who and b.back is not null);
$$;
revoke all on function app.back_open(uuid, uuid) from public, anon;

create or replace function app.can_see_photo(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select path like 'avatar/%'
    or path like 'link/%/' || auth.uid() || '/%'
    or exists (select 1 from app.link_members m where m.user_id = auth.uid() and path like 'link/' || m.session_id || '/%')
    or exists (select 1 from app.post_people pp where pp.photo = path and app.can_see_post(pp.post_id, auth.uid()))
    or exists (select 1 from app.post_people pp where pp.back = path and app.can_see_post(pp.post_id, auth.uid())
      and (app.back_open(auth.uid(), pp.user_id) or exists (select 1 from app.post_people i where i.post_id = pp.post_id and i.user_id = auth.uid())));
$$;

-- 前と違うのは、裏を渡す条件と 'locked'（裏はあるけれど、まだ見られない）だけ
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
        'people', (select jsonb_agg(jsonb_build_object('id', pp.user_id, 'photo', pp.photo, 'back', case when po.id = any (mine) or pp.user_id = any (lit) then pp.back end,
            'locked', pp.back is not null and not (po.id = any (mine) or pp.user_id = any (lit)), 'title', pp.title, 'gone', pp.gone) order by pp.pos) from app.post_people pp where pp.post_id = po.id),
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
