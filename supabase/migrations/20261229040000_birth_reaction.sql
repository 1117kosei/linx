-- 反応を、写真の好きな所に送る「自分の誕生日の数字」にする。1つの投稿に1人1個。
-- 見えるのは写っている人だけ（送った人には自分の数字だけ）。前に送ったハートと星はそのまま残す
alter table app.reactions add column x real check (x between 0 and 1), add column y real check (y between 0 and 1);
alter table app.reactions drop constraint reactions_shape_check;
alter table app.reactions add constraint reactions_shape_check check (shape in ('heart', 'star', 'birth'));

-- x, y は写真の左上を0、右下を1とした場所。もう送ってあれば、そこへ動かす（送った時刻は最初のまま）。
-- 前の版を開いたままの人は p_shape だけで呼ぶので、x, y はなくてもよい
drop function public.react(uuid, text);
create function public.react(p_post uuid, p_shape text, p_x real default null, p_y real default null) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me();
begin
  if not app.can_see_post(p_post, me) then raise exception 'not_found'; end if;
  if p_shape is null then
    delete from app.reactions where post_id = p_post and user_id = me;
  else
    insert into app.reactions as r (post_id, user_id, shape, x, y) values (p_post, me, p_shape, p_x, p_y)
    on conflict (post_id, user_id) do update set shape = excluded.shape, x = excluded.x, y = excluded.y,
      created_at = case when r.shape = excluded.shape then r.created_at else now() end;
  end if;
  -- 見える人にだけ知らせる
  perform app.nudge(array(select user_id from app.post_people where post_id = p_post) || me, 'state');
end $$;
revoke all on function public.react(uuid, text, real, real) from public, anon;
grant execute on function public.react(uuid, text, real, real) to authenticated;

-- 前と違うのは 'reactions' だけ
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
      select jsonb_agg(jsonb_build_object('id', w.id, 'from', w.from_id, 'to', w.to_id, 'stamp', w.stamp, 'text', w.text, 'at', greatest(w.created_at, w.deliver_on::timestamp at time zone 'Asia/Tokyo')) order by w.created_at desc)
      from app.wishes w
      where w.deliver_on > app.today() - 330 and not app.blocked(w.from_id, me)
        and (w.from_id = me or (w.deliver_on <= app.today() and (w.to_id = me or w.to_id = any (fs))))), '[]'::jsonb),
    'annivs', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'who', a.user_id, 'title', a.title, 'month', a.month, 'day', a.day, 'emoji', a.emoji))
      from app.annivs a where a.user_id = me or a.user_id = any (fs)), '[]'::jsonb)
  ) into out from app.profiles p where p.id = me;
  return out;
end $$;
