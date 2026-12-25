-- 内カメも撮るとき、外カメと内カメのどちらから撮るか（inner_first）を、集まりの全員で1つにする。最初は外カメから。
-- 表が外カメ、裏が内カメなのは変わらない
alter table app.link_sessions add column inner_first boolean not null default false;

create or replace function public.link_state() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('now', clock_timestamp(), 'id', s.id, 'code', s.code, 'take', s.take, 'shootAt', s.shoot_at, 'postId', s.post_id, 'selfie', s.selfie, 'innerFirst', s.inner_first,
    'people', case when s.post_id is null then
      (select jsonb_agg(app.person(p, false) || jsonb_build_object('ready', m.ready, 'shot', case when m.photo_take = s.take then m.photo end,
          'back', case when m.photo_take = s.take then m.back end) order by m.joined_at)
        from app.link_members m join app.profiles p on p.id = m.user_id where m.session_id = s.id)
    else
      -- 投稿したあとは、先に閉じた人も入れて、投稿に写っている全員
      (select jsonb_agg(app.person(p, false) || jsonb_build_object('ready', true, 'shot', pp.photo, 'back', pp.back) order by pp.pos)
        from app.post_people pp join app.profiles p on p.id = pp.user_id where pp.post_id = s.post_id)
    end)
  from app.link_members x join app.link_sessions s on s.id = x.session_id where x.user_id = auth.uid();
$$;

create function public.link_inner_first(p_on boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me(); sid uuid;
begin
  perform pg_advisory_xact_lock(76011);
  -- link_selfie と同じで、カウント中は変えない
  update app.link_sessions s set inner_first = p_on
    where s.id = (select session_id from app.link_members where user_id = me) and s.post_id is null and p_on is not null
      and (s.shoot_at is null or s.shoot_at < now() - interval '2 seconds')
    returning s.id into sid;
  if sid is not null then perform app.nudge(app.link_ids(sid), 'link'); end if;
  return public.link_state();
end $$;

revoke all on function public.link_inner_first(boolean) from public, anon;
grant execute on function public.link_inner_first(boolean) to authenticated;
