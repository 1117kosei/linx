-- 撮ったあとに、外カメと内カメのどちらを表にするかを、自分の写真だけ選べるようにする（inner_front）。最初は外カメが表。
-- photo / film がいつも表、back / film_back がいつも裏。選んだら中身を入れかえるだけなので、見せる相手の決まり（裏はいっしょに撮った人だけ）はそのまま
alter table app.link_members add column inner_front boolean not null default false;

-- 内カメは、いつも全員が撮る（オン・オフはなくす）。link_selfie は、開いたままの前の版のアプリのために残すだけで、何も変えない
alter table app.link_sessions alter column selfie set default true;
update app.link_sessions set selfie = true where post_id is null;
create or replace function public.link_selfie(p_on boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform app.need_me();
  return public.link_state();
end $$;

-- 前と違うのは、自分がどちらを表にしているか（innerFront）を足したところだけ
create or replace function public.link_state() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('now', clock_timestamp(), 'id', s.id, 'code', s.code, 'take', s.take, 'shootAt', s.shoot_at, 'postId', s.post_id, 'selfie', s.selfie, 'innerFirst', s.inner_first, 'film', s.film, 'innerFront', x.inner_front,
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

-- 前と違うのは、撮り直したら外カメが表に戻るところだけ
create or replace function public.link_photo(p_take int, p_path text, p_back text default null, p_film text default null, p_film_back text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me(); s app.link_sessions; mine text;
begin
  -- 係が「だめ」と決めるのと同時にならないように、1つずつ進める
  perform pg_advisory_xact_lock(76011);
  select x.* into s from app.link_sessions x join app.link_members m on m.session_id = x.id where m.user_id = me;
  mine := 'link/' || s.id || '/' || me || '/%';
  if s.id is null or p_path is null or p_path not like mine or p_back not like mine or p_film not like mine or p_film_back not like mine then
    raise exception 'bad_photo';
  end if;
  perform app.use_photos(me, array[p_path, p_back, p_film, p_film_back]);
  if s.take = p_take and s.post_id is null then
    update app.link_members set photo = p_path, back = p_back, film = p_film, film_back = case when p_back is not null then p_film_back end, photo_take = p_take, inner_front = false where user_id = me;
    perform app.nudge(app.link_ids(s.id), 'link');
  end if;
  return public.link_state();
end $$;

create function public.link_front(p_inner boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me(); s app.link_sessions; m app.link_members;
begin
  -- 投稿するのと同時にならないように、1つずつ進める
  perform pg_advisory_xact_lock(76011);
  select x.* into m from app.link_members x where x.user_id = me;
  select x.* into s from app.link_sessions x where x.id = m.session_id;
  -- 両方撮れているときだけ。同じほうをもう一度選んでも何もしない
  if s.id is null or p_inner is null or m.inner_front = p_inner or m.photo_take is distinct from s.take or m.photo is null or m.back is null then
    return public.link_state();
  end if;
  update app.link_members set photo = back, back = photo, film = film_back, film_back = film, inner_front = p_inner where user_id = me;
  if s.post_id is null then
    perform app.nudge(app.link_ids(s.id), 'link');
  else
    -- だれかが先に投稿していても、自分が閉じるまでは選べる（タイトルと同じ）
    update app.post_people set photo = back, back = photo where post_id = s.post_id and user_id = me and not gone and photo is not null and back is not null;
    perform app.nudge(app.link_ids(s.id), 'link');
    perform app.nudge(app.post_audience(s.post_id), 'state');
  end if;
  return public.link_state();
end $$;

revoke all on function public.link_front(boolean) from public, anon;
grant execute on function public.link_front(boolean) to authenticated;
