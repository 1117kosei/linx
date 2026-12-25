-- フィルムの色（film）を、集まりの全員の写真にまとめてかける。最初はなし。だれが切りかえたかは残さない。
-- 色をかけた写真は、撮ったときに本人のスマホがもとの写真といっしょに置く（film / film_back）。ここではどちらを見せるかを選ぶだけ
alter table app.link_sessions add column film boolean not null default false;
alter table app.link_members add column film text, add column film_back text;

-- 色をかけた写真がない人（前の版のアプリなど）は、もとの写真のまま
create or replace function public.link_state() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('now', clock_timestamp(), 'id', s.id, 'code', s.code, 'take', s.take, 'shootAt', s.shoot_at, 'postId', s.post_id, 'selfie', s.selfie, 'innerFirst', s.inner_first, 'film', s.film,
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

create function public.link_film(p_on boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me(); sid uuid;
begin
  perform pg_advisory_xact_lock(76011);
  -- 撮ったあとの確認画面で選ぶ。投稿したら変えられない
  update app.link_sessions s set film = p_on
    where s.id = (select session_id from app.link_members where user_id = me) and s.post_id is null and p_on is not null
    returning s.id into sid;
  if sid is not null then perform app.nudge(app.link_ids(sid), 'link'); end if;
  return public.link_state();
end $$;

-- 前の版のアプリは p_film なしで呼ぶ（色をかけても、その人の写真だけもとのまま）
drop function public.link_photo(int, text, text);
create function public.link_photo(p_take int, p_path text, p_back text default null, p_film text default null, p_film_back text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me(); s app.link_sessions; mine text;
begin
  select x.* into s from app.link_sessions x join app.link_members m on m.session_id = x.id where m.user_id = me;
  mine := 'link/' || s.id || '/' || me || '/%';
  if s.id is null or p_path is null or p_path not like mine or p_back not like mine or p_film not like mine or p_film_back not like mine then
    raise exception 'bad_photo';
  end if;
  if s.take = p_take and s.post_id is null then
    update app.link_members set photo = p_path, back = p_back, film = p_film, film_back = case when p_back is not null then p_film_back end, photo_take = p_take where user_id = me;
    perform app.nudge(app.link_ids(s.id), 'link');
  end if;
  return public.link_state();
end $$;

-- 前と違うのは、film のときに色をかけた写真を投稿に入れるところだけ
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
    select new_id, user_id, row_number() over (order by joined_at),
      case when photo_take = s.take then case when s.film then coalesce(film, photo) else photo end end,
      case when photo_take = s.take then case when s.film then coalesce(film_back, back) else back end end,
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

revoke all on function public.link_film(boolean), public.link_photo(int, text, text, text, text) from public, anon;
grant execute on function public.link_film(boolean), public.link_photo(int, text, text, text, text) to authenticated;
