-- ストアの審査に必要なもの: アカウントの削除、通報とお問い合わせ、使えない言葉

-- ---------- アカウントの削除 ----------
-- 写真のファイルは、置き場所（Storage）の係を通さないと本当には消えない。だから2回に分ける:
-- 1) close_account: 自分の写真と投稿を見えなくして、消すファイルの名前を返す  2) スマホがファイルを消す  3) delete_account: 残りを全部消す
create function public.close_account() returns text[]
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me(); audience uuid[]; mine uuid[];
begin
  perform pg_advisory_xact_lock(76011);
  audience := array(select app.friend_ids(me) union select x from app.post_people pp, unnest(app.post_audience(pp.post_id)) x where pp.user_id = me);
  -- 自分しか残っていない投稿（アルバムも）は、投稿ごとなくす
  mine := array(select pp.post_id from app.post_people pp where pp.user_id = me
    and not exists (select 1 from app.post_people o where o.post_id = pp.post_id and o.user_id <> me and not o.gone));
  insert into app.photo_trash (name, user_id)
    select o.name, me from storage.objects o where o.bucket_id = 'photos' and (
      o.name like 'avatar/' || me || '/%'
      or (split_part(o.name, '/', 1) = 'link' and (split_part(o.name, '/', 3) = me::text
        or split_part(o.name, '/', 2) in (select split_part(photo, '/', 2) from app.post_people where post_id = any (mine) and photo is not null))))
    on conflict (name) do update set user_id = excluded.user_id;
  update app.profiles set photo = null, bio = '', pins = '{}' where id = me;
  update app.post_people set gone = true, photo = null, back = null, title = '' where user_id = me;
  delete from app.link_sessions where post_id = any (mine);
  delete from app.posts where id = any (mine);
  perform app.nudge(audience, 'state');
  return array(select name from app.photo_trash where user_id = me);
end $$;

create function public.delete_account() returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me(); audience uuid[];
begin
  if exists (select 1 from storage.objects o where o.bucket_id = 'photos' and (
    o.name like 'avatar/' || me || '/%' or (split_part(o.name, '/', 1) = 'link' and split_part(o.name, '/', 3) = me::text)
    or o.name in (select name from app.photo_trash where user_id = me))) then raise exception 'photos_left'; end if;
  audience := array(select app.friend_ids(me) union select x from app.post_people pp, unnest(app.post_audience(pp.post_id)) x where pp.user_id = me);
  -- プロフィールと、それにつながる表（友達・コメント・チャット・位置・通知の届け先など）も、いっしょに消える
  delete from auth.users where id = me;
  perform app.nudge(array_remove(audience, me), 'state');
end $$;

-- ---------- 通報とお問い合わせ ----------
-- 見られるのは管理画面からだけ。まだ見ていないもの:
--   select r.at, r.kind, r.reason, r.note, r.copy, p.handle as about, u.email as reply_to from app.reports r
--   left join app.profiles p on p.id = r.about left join auth.users u on u.id = r.who where r.done_at is null order by r.at;
-- 見終わったら: update app.reports set done_at = now() where id = '…';
create table app.reports (
  id uuid primary key default gen_random_uuid(),
  who uuid references app.profiles on delete set null,
  kind text not null check (kind in ('post', 'comment', 'person', 'contact')),
  about uuid,
  ref uuid,
  reason text not null default '' check (char_length(reason) <= 40),
  note text not null default '' check (char_length(note) <= 1000),
  -- 通報されたときの中身。相手があとで消しても、何があったか分かるように
  copy jsonb,
  at timestamptz not null default now(),
  done_at timestamptz
);
create index on app.reports (who, at);
alter table app.reports enable row level security;
revoke all on app.reports from public, anon, authenticated;

create function public.report(p_kind text, p_ref uuid, p_reason text, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me(); v_about uuid; v_copy jsonb;
begin
  if (select count(*) from app.reports where who = me and at > now() - interval '1 day') >= 20 then raise exception 'too_many'; end if;
  if p_kind = 'post' then
    if not app.can_see_post(p_ref, me) then raise exception 'not_found'; end if;
    select (array_agg(user_id order by pos))[1], jsonb_agg(jsonb_build_object('id', user_id, 'photo', photo, 'back', back, 'title', title) order by pos)
      into v_about, v_copy from app.post_people where post_id = p_ref;
  elsif p_kind = 'comment' then
    select c.user_id, jsonb_build_object('text', c.text, 'post', c.post_id) into v_about, v_copy
      from app.comments c where c.id = p_ref and app.can_see_post(c.post_id, me);
    if v_about is null then raise exception 'not_found'; end if;
  elsif p_kind = 'person' then
    select p.id, app.person(p, false) || jsonb_build_object('bio', p.bio) into v_about, v_copy from app.profiles p where p.id = p_ref and p.id <> me;
    if v_about is null then raise exception 'not_found'; end if;
  elsif btrim(p_note) = '' then raise exception 'empty';
  end if;
  insert into app.reports (who, kind, about, ref, reason, note, copy) values (me, p_kind, v_about, p_ref, p_reason, btrim(p_note), v_copy);
end $$;

revoke all on function public.close_account(), public.delete_account(), public.report(text, uuid, text, text) from public, anon;
grant execute on function public.close_account(), public.delete_account(), public.report(text, uuid, text, text) to authenticated;

-- ---------- 使えない言葉 ----------
-- ふつうの言葉を止めないように、はっきりひどいものだけ。全角・半角と、間に入れた空白や記号の違いは同じに見る
create function app.bad_words(t text) returns boolean
language sql immutable set search_path = '' as $$
  select regexp_replace(lower(normalize(coalesce(t, ''), nfkc)), '[\s・.,_*＊〇○-]+', '', 'g') ~
      '死ね(?![るばたなずま])|氏ね(?![るばたなずま])|殺すぞ|殺してやる|ぶっ殺|ぶっころ|自殺しろ|きちがい|キチガイ|レイプ|強姦|児童ポルノ|児ポ|援助交際|援交|(?<![ァ-ヶー])マンコ(?![ァ-ヶー])|おまんこ|(?<![ァ-ヶー])チンポ(?![ァ-ヶー])|おちんぽ|killyourself|childporn|nigger|nigga|faggot'
    or lower(normalize(coalesce(t, ''), nfkc)) ~ '\m(kys|rape)\M';
$$;

create function app.check_words() returns trigger
language plpgsql set search_path = '' as $$
declare c text;
begin
  foreach c in array tg_argv loop
    if app.bad_words(to_jsonb(new) ->> c) then raise exception 'bad_words'; end if;
  end loop;
  return new;
end $$;
revoke all on function app.bad_words(text), app.check_words() from public, anon, authenticated;
create trigger words before insert or update of name, bio, handle on app.profiles for each row execute function app.check_words('name', 'bio', 'handle');
create trigger words before insert or update of title on app.post_people for each row execute function app.check_words('title');
create trigger words before insert or update of text on app.comments for each row execute function app.check_words('text');
create trigger words before insert or update of text on app.messages for each row execute function app.check_words('text');
create trigger words before insert or update of text on app.wishes for each row execute function app.check_words('text');
create trigger words before insert or update of title on app.annivs for each row execute function app.check_words('title');
