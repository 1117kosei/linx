-- 投稿を消せるようにする。写っている人ならだれでも消せて、消すと全員の画面からなくなる

-- 消した投稿の写真のうち、まだ置き場所に残っているもの。消した人のスマホが、あとで本当に消す
create table app.photo_trash (
  name text primary key,
  user_id uuid not null references app.profiles on delete cascade
);
create index on app.photo_trash (user_id);

create function app.can_drop_photo(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from app.photo_trash where name = path and user_id = auth.uid());
$$;

create function public.delete_post(p_post uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me(); audience uuid[]; s uuid; waiting uuid[];
begin
  perform pg_advisory_xact_lock(76011);
  if not exists (select 1 from app.post_people where post_id = p_post and user_id = me) then raise exception 'not_found'; end if;
  audience := app.post_audience(p_post);
  -- 撮り直す前の写真も、いっしょに消す（写真は link/集まり/人/ に入っている）
  insert into app.photo_trash (name, user_id)
    select o.name, me from storage.objects o
    where o.bucket_id = 'photos' and split_part(o.name, '/', 1) = 'link'
      and split_part(o.name, '/', 2) in (select split_part(photo, '/', 2) from app.post_people where post_id = p_post and photo is not null)
    on conflict do nothing;
  update app.profiles set pins = array_remove(pins, p_post) where p_post = any (pins);
  -- まだタイトルを付けている人がいたら、その画面も終わりにする
  select id into s from app.link_sessions where post_id = p_post;
  if s is not null then
    waiting := app.link_ids(s);
    delete from app.link_sessions where id = s;
    perform app.nudge(waiting, 'link');
  end if;
  delete from app.posts where id = p_post;
  perform app.nudge(audience, 'state');
end $$;

-- 自分が消した投稿の写真で、まだ残っているもの
create function public.photo_trash() returns text[]
language plpgsql security definer set search_path = '' as $$
begin
  delete from app.photo_trash t where t.user_id = auth.uid()
    and not exists (select 1 from storage.objects o where o.bucket_id = 'photos' and o.name = t.name);
  return array(select name from app.photo_trash where user_id = auth.uid());
end $$;

revoke all on function app.can_drop_photo(text), public.delete_post(uuid), public.photo_trash() from public, anon;
grant execute on function app.can_drop_photo(text), public.delete_post(uuid), public.photo_trash() to authenticated;

create policy "linx photos trash read" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and app.can_drop_photo(name));
create policy "linx photos trash delete" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and app.can_drop_photo(name));
