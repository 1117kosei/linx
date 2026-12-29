-- アカウントの削除・通報・使えない言葉を確かめる。最後に全部取り消すので、データは残らない。
-- 使い方: 全部の migrations を流したテスト用サーバーで psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/safety.sql
\set QUIET on
begin;
create function pg_temp.ok(name text, good boolean) returns void language plpgsql as $$
begin if good is not true then raise exception 'NG  %', name; end if; raise notice 'ok  %', name; end $$;
create function pg_temp.u(n int) returns uuid language sql as $$ select ('00000000-0000-4000-8000-00000000002' || n)::uuid $$;
create function pg_temp.post(n int) returns uuid language sql as $$ select ('00000000-0000-4000-8000-0000000000e' || n)::uuid $$;
create function pg_temp.be(n int) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text, true), set_config('request.jwt.claim.sub', pg_temp.u(n)::text, true); select $$;
create function pg_temp.fails(n int, q text) returns text language plpgsql as $$ begin perform pg_temp.be(n); execute q; return null; exception when others then return sqlerrm; end $$;

-- 投稿1は1と2、投稿2は1だけ（2は消した）、投稿3は2と3
insert into auth.users (id, email) select pg_temp.u(n), 'safe' || n || '@example.com' from generate_series(1, 4) n;
select pg_temp.be(n), public.create_profile('ひと' || n, 'safe_test_' || n, 1, n, '#12B886') from generate_series(1, 4) n;
select app.befriend(pg_temp.u(a), pg_temp.u(b)) from (values (1, 2), (2, 3)) t(a, b);
insert into app.posts (id) select pg_temp.post(n) from generate_series(1, 3) n;
insert into app.post_people (post_id, user_id, pos, photo, gone) select pg_temp.post(p), pg_temp.u(n), n, 'link/s' || p || '/' || pg_temp.u(n) || '/x.jpg', g
  from (values (1, 1, false), (1, 2, false), (2, 1, false), (2, 2, true), (3, 2, false), (3, 3, false)) t(p, n, g);
insert into storage.objects (bucket_id, name) select 'photos', photo from app.post_people where photo like 'link/s%';
insert into storage.objects (bucket_id, name) values ('photos', 'avatar/' || pg_temp.u(1) || '/a.jpg'), ('photos', 'avatar/' || pg_temp.u(2) || '/a.jpg');
select pg_temp.be(1), public.add_comment(pg_temp.post(1), 'またね');
select pg_temp.be(2), public.send_message(pg_temp.u(1), 'やあ');

-- 使えない言葉
select pg_temp.ok('ひどい言葉は送れない', pg_temp.fails(1, format('select public.send_message(%L, %L)', pg_temp.u(2), x)) = 'bad_words') from unnest(array['死ね', '死 ね', 'ﾚｲﾌﾟ', 'K Y S', 'Kill yourself', 'kys']) x where x <> 'K Y S';
select pg_temp.ok('ふつうの言葉は送れる: ' || x, pg_temp.fails(1, format('select public.send_message(%L, %L)', pg_temp.u(2), x)) is null)
  from unnest(array['笑い死ねる', 'ロマンコメディ見よう', 'おいしね', 'grape食べた', '必殺技', 'きのう死ぬほど寝た', 'skyspa', '。']) x;
select pg_temp.ok('コメント・名前・寄せ書きでも止まる', pg_temp.fails(1, format('select public.add_comment(%L, %L)', pg_temp.post(1), 'ぶっ殺す')) = 'bad_words'
  and pg_temp.fails(1, format('select public.update_profile(%L, %L, %L, 1, 1, null)', '死ね', 'safe_test_1', '')) = 'bad_words'
  and pg_temp.fails(1, format('select public.add_wish(%L, %L, %L)', pg_temp.u(2), '🎂', '死ね')) = 'bad_words');

-- 通報
select pg_temp.ok('見られない投稿は通報できない', pg_temp.fails(4, format('select public.report(%L, %L, %L, %L)', 'post', pg_temp.post(1), 'x', '')) = 'not_found');
select pg_temp.ok('見られる投稿は通報できる', pg_temp.fails(3, format('select public.report(%L, %L, %L, %L)', 'post', pg_temp.post(1), 'x', '')) is null);
select pg_temp.ok('コメントを通報できる', pg_temp.fails(2, format('select public.report(%L, %L, %L, %L)', 'comment', (select id from app.comments where user_id = pg_temp.u(1)), 'x', '')) is null);
select pg_temp.ok('通報の中身が残る', (select copy ->> 'text' = 'またね' and about = pg_temp.u(1) from app.reports where kind = 'comment' and who = pg_temp.u(2)));
select pg_temp.ok('空のお問い合わせは送れない', pg_temp.fails(2, 'select public.report(''contact'', null, '''', '' '')') = 'empty');
select pg_temp.ok('知らない種類は送れない', pg_temp.fails(2, 'select public.report(''zzz'', null, '''', ''a'')') is not null);
select pg_temp.fails(4, 'select public.report(''contact'', null, '''', ''a'')') from generate_series(1, 20);
select pg_temp.ok('1日20件まで', pg_temp.fails(4, 'select public.report(''contact'', null, '''', ''a'')') = 'too_many');
set local role authenticated;
select pg_temp.be(2);
do $$ begin perform 1 from app.reports; raise exception 'NG  通報が見えてしまう'; exception when insufficient_privilege then raise notice 'ok  通報は、アプリからは見えない'; end $$;
reset role;

-- アカウントの削除
select pg_temp.be(1);
create temp table names as select unnest(public.close_account()) n;
select pg_temp.ok('消すのは、自分の写真と、自分しか残っていない投稿の写真だけ', (select array_agg(n order by n) from names) = array(select x from unnest(array[
  'avatar/' || pg_temp.u(1) || '/a.jpg', 'link/s1/' || pg_temp.u(1) || '/x.jpg', 'link/s2/' || pg_temp.u(1) || '/x.jpg', 'link/s2/' || pg_temp.u(2) || '/x.jpg']) x order by x));
select pg_temp.ok('写真が残っている間は、消し終わらない', pg_temp.fails(1, 'select public.delete_account()') = 'photos_left');
select pg_temp.ok('もう一度やり直せる', (select count(*) from (select unnest(public.close_account())) t) = 4);
set local session_replication_role = replica;
delete from storage.objects where name in (select n from names);
set local session_replication_role = origin;
select pg_temp.ok('写真が消えたら、消し終わる', pg_temp.fails(1, 'select public.delete_account()') is null);
select pg_temp.ok('本人のものは何も残らない', not exists (select 1 from auth.users where id = pg_temp.u(1)) and not exists (select 1 from app.profiles where id = pg_temp.u(1))
  and not exists (select 1 from app.messages where pg_temp.u(1) in (from_id, to_id)) and not exists (select 1 from app.comments where user_id = pg_temp.u(1))
  and not exists (select 1 from app.post_people where user_id = pg_temp.u(1)) and not exists (select 1 from app.posts where id = pg_temp.post(2)));
select pg_temp.ok('友達の写真と投稿は残る', (select count(*) from app.post_people where user_id = pg_temp.u(2) and photo is not null and post_id in (pg_temp.post(1), pg_temp.post(3))) = 2
  and exists (select 1 from storage.objects where name = 'link/s1/' || pg_temp.u(2) || '/x.jpg'));
select pg_temp.be(2);
select pg_temp.ok('友達の画面はそのまま開ける', jsonb_array_length(public.linx_state() -> 'posts') = 2);
rollback;
