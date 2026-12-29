-- よくない写真（はだかなど性的なもの）を自動で止める。見分けるのは supabase/functions/photo-check で、写真は外に送らない。
-- アプリは写真を置いたあとに係へ見てもらい、だめなら使わない。それをしないアプリ（前の版・改造したもの）や、係が止まっていたときの
-- 写真は、使われたときにここへ「まだ」で入り、係があとから見て、だめなら投稿からも消す。
-- 係が止まっていても写真は送れる（いっしょにいる今しか撮れないので、待たせない）。
create table app.photo_checks (
  name text primary key,
  user_id uuid not null references app.profiles on delete cascade,
  -- null=まだ見ていない
  ok boolean,
  -- 性的らしさ（0〜1）。写真そのものは残さない
  score real,
  tries int not null default 0,
  tried_at timestamptz,
  at timestamptz not null default now()
);
create index on app.photo_checks (user_id);
create index on app.photo_checks (at) where ok is null;
alter table app.photo_checks enable row level security;
revoke all on app.photo_checks from public, anon, authenticated;
-- 止めた写真の数を見る: select user_id, count(*), max(at) from app.photo_checks where not ok group by 1 order by 2 desc;

-- 見分ける係の重み（写真ではない）の置き場所。係だけが読み書きする
insert into storage.buckets (id, name, public, file_size_limit) values ('check', 'check', false, 8388608) on conflict do nothing;

-- 係を呼ぶ（合言葉は通知の係と同じ）
create function app.photo_kick() returns void
language sql security definer set search_path = '' as $$
  select net.http_post(url := regexp_replace(url, '[^/]+$', 'photo-check'), body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-linx-hook', hook), timeout_milliseconds := 30000) from app.push_config;
$$;

-- 写真を使う前に通す。止めた写真なら使わせず、まだ見ていない写真は係に見てもらう
create function app.use_photos(me uuid, names text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from app.photo_checks where name = any (names) and not ok) then raise exception 'stopped_photo'; end if;
  insert into app.photo_checks (name, user_id) select distinct n, me from unnest(names) n where n is not null on conflict (name) do nothing;
  if exists (select 1 from app.photo_checks where name = any (names) and ok is null) then perform app.photo_kick(); end if;
end $$;

-- 前のものに、写真を確かめるところを足しただけ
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
    update app.link_members set photo = p_path, back = p_back, film = p_film, film_back = case when p_back is not null then p_film_back end, photo_take = p_take where user_id = me;
    perform app.nudge(app.link_ids(s.id), 'link');
  end if;
  return public.link_state();
end $$;

-- これも、写真を確かめるところを足しただけ
create or replace function public.update_profile(p_name text, p_handle text, p_bio text, p_month int, p_day int, p_photo text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me();
begin
  if p_photo is not null and p_photo not like 'avatar/' || me || '/%' then raise exception 'bad_photo'; end if;
  perform pg_advisory_xact_lock(76011);
  if p_photo is distinct from (select photo from app.profiles where id = me) then perform app.use_photos(me, array[p_photo]); end if;
  update app.profiles set name = btrim(p_name), handle = p_handle, bio = p_bio, month = p_month, day = p_day, photo = p_photo where id = me;
  perform app.nudge(array(select app.friend_ids(me)) || me, 'state');
end $$;

-- アプリから: 自分の写真だけを返す。もう見たものは結果つき
create function public.photo_ask(p_names text[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := app.need_me();
begin
  return coalesce((select jsonb_agg(jsonb_build_object('name', o.name, 'ok', c.ok)) from storage.objects o left join app.photo_checks c on c.name = o.name
    where o.bucket_id = 'photos' and o.name = any (p_names[1:4])
      and (o.name like 'avatar/' || me || '/%' or (split_part(o.name, '/', 1) = 'link' and split_part(o.name, '/', 3) = me::text))), '[]'::jsonb);
end $$;

-- ---------- 係だけが呼ぶ（service_role） ----------
-- 合言葉が合えば、まだ見ていない写真を少しずつ渡す。5回ためしてもだめならあきらめる
create function public.photo_due(p_hook text) returns text[]
language plpgsql security definer set search_path = '' as $$
declare names text[];
begin
  if not exists (select 1 from app.push_config where hook = p_hook) then return null; end if;
  delete from app.photo_checks c where c.ok is null and not exists (select 1 from storage.objects o where o.bucket_id = 'photos' and o.name = c.name);
  with t as (
    update app.photo_checks set tries = tries + 1, tried_at = clock_timestamp() where name in (
      select name from app.photo_checks where ok is null and tries < 5 and (tried_at is null or tried_at < clock_timestamp() - interval '1 minute')
        order by at limit 4 for update skip locked) returning name)
  select coalesce(array_agg(name), '{}') into names from t;
  return names;
end $$;

-- 結果を残す。だめなら、使われている所から外して、消すファイルの名前を返す
create function public.photo_judge(p_name text, p_ok boolean, p_score real) returns text[]
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := (case when p_name like 'avatar/%' then split_part(p_name, '/', 2) else split_part(p_name, '/', 3) end)::uuid;
  m app.link_members; drop_ text[] := array[p_name]; pids uuid[]; audience uuid[];
begin
  perform pg_advisory_xact_lock(76011);
  insert into app.photo_checks (name, user_id, ok, score) values (p_name, v_user, p_ok, p_score)
    on conflict (name) do update set ok = excluded.ok, score = excluded.score;
  if p_ok then return '{}'; end if;
  -- フィルムの色をかけた1枚は同じ写真なので、もとの1枚といっしょに止める
  select * into m from app.link_members where user_id = v_user and p_name in (photo, back, film, film_back);
  if p_name in (m.photo, m.film) then drop_ := drop_ || array[m.photo, m.film]; end if;
  if p_name in (m.back, m.film_back) then drop_ := drop_ || array[m.back, m.film_back]; end if;
  drop_ := array(select distinct x from unnest(drop_) x where x is not null);
  insert into app.photo_checks (name, user_id, ok, score) select x, v_user, false, p_score from unnest(drop_) x on conflict (name) do update set ok = false;
  -- 外カメの写真がだめなら、その人の分は「まだ撮っていない」に戻る
  update app.link_members set photo = null, film = null, back = null, film_back = null, photo_take = null where user_id = v_user and (photo = any (drop_) or film = any (drop_));
  update app.link_members set back = null, film_back = null where user_id = v_user and (back = any (drop_) or film_back = any (drop_));
  pids := array(select post_id from app.post_people where user_id = v_user and (photo = any (drop_) or back = any (drop_)));
  update app.post_people set photo = null where user_id = v_user and photo = any (drop_);
  update app.post_people set back = null where user_id = v_user and back = any (drop_);
  update app.profiles set photo = null where id = v_user and photo = any (drop_);
  audience := array(select distinct x from (select unnest(app.post_audience(p)) x from unnest(pids) p union select app.friend_ids(v_user) union select v_user) t);
  if m.session_id is not null then perform app.nudge(app.link_ids(m.session_id), 'link'); end if;
  perform app.nudge(audience, 'state');
  return drop_;
end $$;

-- 係が止まっていた間の写真を、あとから見る
create function app.photo_later() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from app.photo_checks where ok is null and tries < 5) then perform app.photo_kick(); end if;
end $$;
select cron.schedule('photo-check', '*/5 * * * *', 'select app.photo_later()');

revoke all on function app.photo_kick(), app.use_photos(uuid, text[]), app.photo_later(),
  public.photo_ask(text[]), public.photo_due(text), public.photo_judge(text, boolean, real) from public, anon, authenticated;
grant execute on function public.photo_ask(text[]) to authenticated;
grant execute on function public.photo_due(text), public.photo_judge(text, boolean, real) to service_role;
