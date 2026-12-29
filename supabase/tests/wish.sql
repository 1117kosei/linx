-- 寄せ書きに添えた写真が、誕生日の本人と書いた人だけに届くかを確かめる。最後に全部取り消すので、データは残らない。
-- 使い方: 全部の migrations を流したテスト用サーバーで psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/wish.sql
\set QUIET on
begin;
create function pg_temp.ok(name text, good boolean) returns void language plpgsql as $$
begin if good is not true then raise exception 'NG  %', name; end if; raise notice 'ok  %', name; end $$;
create function pg_temp.u(n int) returns uuid language sql as $$ select ('00000000-0000-4000-8000-00000000001' || n)::uuid $$;
create function pg_temp.be(n int) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text, true), set_config('request.jwt.claim.sub', pg_temp.u(n)::text, true); select $$;
create function pg_temp.fails(q text) returns text language plpgsql as $$ begin execute q; return null; exception when others then return sqlerrm; end $$;
create function pg_temp.post(n int) returns uuid language sql as $$ select ('00000000-0000-4000-8000-0000000000f' || n)::uuid $$;
create function pg_temp.got(n int) returns jsonb language plpgsql as $$ begin perform pg_temp.be(n); return public.linx_state() -> 'wishes'; end $$;
create function pg_temp.wish(n int, too int, variadic posts uuid[]) returns text language plpgsql as $$ begin perform pg_temp.be(n);
  return pg_temp.fails(format('select public.add_wish(%L, %L, %L, %L)', pg_temp.u(too), '🎂', 'おめでとう', posts)); end $$;
create function pg_temp.long(k int) returns text language plpgsql as $$ begin perform pg_temp.be(2);
  return pg_temp.fails(format('select public.add_wish(%L, %L, %L)', pg_temp.u(1), '🎂', repeat('あ', k))); end $$;

-- 1は今日が誕生日。2と3は1の友達、4は2だけの友達。投稿1は1と2、投稿2は2と3が写っている
insert into auth.users (id, email) select pg_temp.u(n), 'wish' || n || '@example.com' from generate_series(1, 4) n;
select pg_temp.be(n), public.create_profile('ひと' || n, 'wish_test_' || n, extract(month from app.today() + (n - 1) * 40)::int, extract(day from app.today() + (n - 1) * 40)::int, '#12B886') from generate_series(1, 4) n;
select app.befriend(pg_temp.u(a), pg_temp.u(b)) from (values (1, 2), (1, 3), (2, 3), (2, 4)) t(a, b);
insert into app.posts (id) select pg_temp.post(n) from generate_series(1, 2) n;
insert into app.post_people (post_id, user_id, pos, photo) select pg_temp.post(p), pg_temp.u(n), n, 'link/test/' || p || n || '.jpg' from (values (1, 1), (1, 2), (2, 2), (2, 3)) t(p, n);

select pg_temp.ok('相手が写っていない写真は添えられない', pg_temp.wish(2, 1, pg_temp.post(2)) = 'not_found');
select pg_temp.ok('自分が写っていない写真は添えられない', pg_temp.wish(3, 1, pg_temp.post(1)) = 'not_found');
select pg_temp.ok('友達でない人には送れない', pg_temp.wish(4, 1, variadic '{}') = 'not_friends');
select pg_temp.ok('ふたりの写真は添えられる', pg_temp.wish(2, 1, pg_temp.post(1)) is null);
select pg_temp.be(3), public.add_wish(pg_temp.u(1), '🎉', '前の版からでも送れる');
select pg_temp.ok('本人に写真が届く', pg_temp.got(1) @> format('[{"from": "%s", "posts": ["%s"]}]', pg_temp.u(2), pg_temp.post(1))::jsonb and jsonb_array_length(pg_temp.got(1)) = 2);
select pg_temp.ok('書いた人にも見える', pg_temp.got(2) @> format('[{"from": "%s", "posts": ["%s"]}]', pg_temp.u(2), pg_temp.post(1))::jsonb);
select pg_temp.ok('ほかの友達には言葉だけ', pg_temp.got(3) @> format('[{"from": "%s", "posts": []}]', pg_temp.u(2))::jsonb);
select pg_temp.ok('1枚でもだめな写真があれば送れない', pg_temp.wish(2, 1, pg_temp.post(1), pg_temp.post(2)) = 'not_found');
select pg_temp.ok('7枚は送れない', pg_temp.wish(2, 1, variadic array_fill(pg_temp.post(1), array[7])) is not null);
select pg_temp.ok('長い言葉も送れる', pg_temp.long(200) is null and pg_temp.long(201) is not null);
select pg_temp.ok('書き直しても1人1つ', jsonb_array_length(pg_temp.got(1)) = 2);
-- アルバム: 1が、2と撮った写真をまとめて出す。3は1の友達、4は1の友達ではない
create function pg_temp.album(n int, variadic posts uuid[]) returns text language plpgsql as $$ begin perform pg_temp.be(n); return pg_temp.fails(format('select public.post_album(%L)', posts)); end $$;
create function pg_temp.sees(n int, path text) returns boolean language plpgsql as $$ begin perform pg_temp.be(n); return app.can_see_photo(path); end $$;
create function pg_temp.albums(n int) returns jsonb language plpgsql as $$ begin perform pg_temp.be(n); return jsonb_path_query_array(public.linx_state(), '$.posts[*].album[*]'); end $$;
update app.posts set created_at = now() - interval '90 days' where id = pg_temp.post(1);
select pg_temp.ok('誕生日でない人は、アルバムを出せない', pg_temp.album(2, pg_temp.post(1)) = 'not_birthday');
select pg_temp.ok('自分が写っていない写真は、まとめられない', pg_temp.album(1, pg_temp.post(1), pg_temp.post(2)) = 'not_found');
select pg_temp.ok('空では出せない', pg_temp.album(1, variadic '{}') = 'not_found');
select pg_temp.ok('誕生日の人は出せる', pg_temp.album(1, pg_temp.post(1)) is null);
select pg_temp.ok('アルバムは1日1つ', pg_temp.album(1, pg_temp.post(1)) = 'done');
select pg_temp.ok('アルバムだけでは、今日撮ったことにならない', not app.shot_today(pg_temp.u(1)));
select pg_temp.ok('友達にアルバムが届く', jsonb_array_length(pg_temp.albums(3)) = 1 and jsonb_array_length(pg_temp.albums(3) -> 0) = 2);
select pg_temp.ok('友達はアルバムの写真を開ける', pg_temp.sees(3, 'link/test/12.jpg'));
select pg_temp.ok('出した人の友達でなければ、アルバムは届かない', not exists (select 1 from app.posts where album <> '{}' and app.can_see_post(id, pg_temp.u(4))));
insert into app.blocks select pg_temp.u(2), pg_temp.u(3);
select pg_temp.ok('写っている人とブロックの関係なら、その写真は届かない', pg_temp.albums(3) = '[]' and not pg_temp.sees(3, 'link/test/12.jpg'));
delete from app.blocks where true;

select pg_temp.wish(2, 1, pg_temp.post(1));
delete from app.posts where id = pg_temp.post(1);
select pg_temp.ok('写真が消えても、言葉は残る', pg_temp.got(1) @> format('[{"from": "%s", "text": "おめでとう"}]', pg_temp.u(2))::jsonb);
rollback;
