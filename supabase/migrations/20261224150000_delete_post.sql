-- 投稿を消せるようにする。1枚をいっしょに撮っても投稿は1人ずつのものなので、消した人の分だけがなくなる。
-- 写っている全員が消したら、投稿も写真も本当になくす
alter table app.post_people add column gone boolean not null default false;

-- 消した人の友達には、その人を通しては見えない。消した本人には、ほかの人の投稿としても出さない
create or replace function app.can_see_post(p uuid, x uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from app.post_people pp where pp.post_id = p and not pp.gone and (pp.user_id = x or app.are_friends(pp.user_id, x)))
    and not exists (select 1 from app.post_people pp where pp.post_id = p and (app.blocked(pp.user_id, x) or (pp.user_id = x and pp.gone)));
$$;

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
    (select p.id from app.posts p join app.post_people pp on pp.post_id = p.id and pp.user_id = me and not pp.gone order by p.created_at desc limit 400)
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
        'people', (select jsonb_agg(jsonb_build_object('id', pp.user_id, 'photo', pp.photo, 'title', pp.title, 'gone', pp.gone) order by pp.pos) from app.post_people pp where pp.post_id = po.id),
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

create or replace function public.set_pins(p_pins uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me();
begin
  if exists (select 1 from unnest(p_pins) x where not exists (select 1 from app.post_people where post_id = x and user_id = me and not gone)) then
    raise exception 'bad_pin';
  end if;
  update app.profiles set pins = p_pins where id = me;
end $$;

-- なくなった投稿の写真のうち、まだ置き場所に残っているもの。最後に消した人のスマホが、あとで本当に消す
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
declare me uuid := app.need_me(); audience uuid[];
begin
  perform pg_advisory_xact_lock(76011);
  update app.post_people set gone = true, title = '' where post_id = p_post and user_id = me and not gone;
  if not found then raise exception 'not_found'; end if;
  update app.profiles set pins = array_remove(pins, p_post) where id = me;
  audience := app.post_audience(p_post);
  if exists (select 1 from app.post_people where post_id = p_post and not gone) then
    perform app.nudge(audience, 'state');
    return;
  end if;
  -- 撮り直す前の写真も、いっしょに消す（写真は link/集まり/人/ に入っている）
  insert into app.photo_trash (name, user_id)
    select o.name, me from storage.objects o
    where o.bucket_id = 'photos' and split_part(o.name, '/', 1) = 'link'
      and split_part(o.name, '/', 2) in (select split_part(photo, '/', 2) from app.post_people where post_id = p_post and photo is not null)
    on conflict do nothing;
  delete from app.link_sessions where post_id = p_post;
  delete from app.posts where id = p_post;
  perform app.nudge(audience, 'state');
end $$;

-- 自分が最後に消した投稿の写真で、まだ残っているもの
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
