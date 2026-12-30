-- 「撮り直す」を押すと、全員が撮る前の画面に戻る（again）。そこでどちらのカメラから撮るかを選んで、もう一度シャッターを押す。
-- さっきの写真は、次に撮るまで残しておく（again をもとに戻せば、撮ったあとの画面に戻れる）
alter table app.link_sessions add column again boolean not null default false;

-- 前と違うのは、again を足したところだけ
create or replace function public.link_state() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('now', clock_timestamp(), 'id', s.id, 'code', s.code, 'take', s.take, 'shootAt', s.shoot_at, 'postId', s.post_id, 'selfie', s.selfie, 'innerFirst', s.inner_first, 'film', s.film, 'innerFront', x.inner_front, 'again', s.again,
    'people', case when s.post_id is null then
      (select jsonb_agg(app.person(p, false) || jsonb_build_object('ready', m.ready,
          'shot', case when m.photo_take = s.take then case when s.film then coalesce(m.film, m.photo) else m.photo end end,
          'back', case when m.photo_take = s.take then case when s.film then coalesce(m.film_back, m.back) else m.back end end) order by m.joined_at)
        from app.link_members m join app.profiles p on p.id = m.user_id where m.session_id = s.id)
    else
      -- 投稿したあとは、先に閉じた人も入れて、投稿に写っている全員
      (select jsonb_agg(app.person(p, false) || jsonb_build_object('ready', true, 'shot', pp.photo, 'back', pp.back) order by pp.pos)
        from app.post_people pp join app.profiles p on p.id = pp.user_id where pp.post_id = s.post_id)
    end)
  from app.link_members x join app.link_sessions s on s.id = x.session_id where x.user_id = auth.uid();
$$;

-- 前と違うのは、撮りはじめたら again を戻すところだけ
create or replace function public.link_shoot() returns jsonb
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
    if n > 3 and (got = n or s.shoot_at > now() - interval '15 seconds') then raise exception 'one_shot'; end if;
  end if;
  update app.link_sessions set take = take + 1, shoot_at = clock_timestamp() + interval '4 seconds', again = false where id = s.id;
  perform app.nudge(app.link_ids(s.id), 'link');
  return public.link_state();
end $$;

create function public.link_again(p_on boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me(); s app.link_sessions; n int; got int;
begin
  perform pg_advisory_xact_lock(76011);
  select x.* into s from app.link_sessions x join app.link_members m on m.session_id = x.id where m.user_id = me;
  -- だれかが先に投稿していたら、投稿のほうを見せる
  if s.id is null or p_on is null or s.post_id is not null or s.take = 0 or s.again = p_on then return public.link_state(); end if;
  if p_on then
    select count(*), count(*) filter (where photo_take = s.take) into n, got from app.link_members where session_id = s.id;
    if got < n and s.shoot_at > now() - interval '15 seconds' then raise exception 'not_ready'; end if;
    if n > 3 and got = n then raise exception 'one_shot'; end if; -- 4人以上は一発勝負（link_shoot と同じ）
  end if;
  update app.link_sessions set again = p_on where id = s.id;
  perform app.nudge(app.link_ids(s.id), 'link');
  return public.link_state();
end $$;

revoke all on function public.link_again(boolean) from public, anon;
grant execute on function public.link_again(boolean) to authenticated;
