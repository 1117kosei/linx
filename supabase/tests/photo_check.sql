-- 写真の自動チェックで、止めた写真が使えないこと・あとから外れることを確かめる。最後に全部取り消すので、データは残らない。
-- 使い方: 全部の migrations を流したテスト用サーバーで psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/photo_check.sql
\set QUIET on
begin;
create function pg_temp.ok(name text, good boolean) returns void language plpgsql as $$
begin if good is not true then raise exception 'NG  %', name; end if; raise notice 'ok  %', name; end $$;
create function pg_temp.u(n int) returns uuid language sql as $$ select ('00000000-0000-4000-8000-00000000003' || n)::uuid $$;
create function pg_temp.f(n int, k text) returns text language sql as $$ select 'link/00000000-0000-4000-8000-0000000000f1/' || pg_temp.u(n) || '/' || k || '.jpg' $$;
create function pg_temp.be(n int) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text, true), set_config('request.jwt.claim.sub', pg_temp.u(n)::text, true); select $$;
create function pg_temp.fails(n int, q text) returns text language plpgsql as $$ begin perform pg_temp.be(n); execute q; return null; exception when others then return sqlerrm; end $$;

insert into auth.users (id, email) select pg_temp.u(n), 'photo' || n || '@example.com' from generate_series(1, 2) n;
select pg_temp.be(n), public.create_profile('ひと' || n, 'photo_test_' || n, 1, n, '#12B886') from generate_series(1, 2) n;
insert into app.link_sessions (id, code, take) values ('00000000-0000-4000-8000-0000000000f1', 'zz99', 1);
insert into app.link_members (user_id, session_id) select pg_temp.u(n), '00000000-0000-4000-8000-0000000000f1' from generate_series(1, 2) n;
insert into storage.objects (bucket_id, name) select 'photos', pg_temp.f(n, k) from generate_series(1, 2) n, unnest(array['a', 'af', 'b', 'bf', 'ng']) k;

select pg_temp.be(1);
select pg_temp.ok('自分の写真だけを見てもらえる', public.photo_ask(array[pg_temp.f(1, 'a'), pg_temp.f(2, 'a')]) = jsonb_build_array(jsonb_build_object('name', pg_temp.f(1, 'a'), 'ok', null)));
select public.photo_judge(pg_temp.f(1, 'ng'), false, 0.9);
select pg_temp.ok('止めた写真は、表にも裏にも使えない', pg_temp.fails(1, format('select public.link_photo(1, %L)', pg_temp.f(1, 'ng'))) = 'stopped_photo'
  and pg_temp.fails(1, format('select public.link_photo(1, %L, %L)', pg_temp.f(1, 'a'), pg_temp.f(1, 'ng'))) = 'stopped_photo');
select public.photo_judge(pg_temp.f(1, k), true, 0.1) from unnest(array['a', 'af', 'b', 'bf']) k;
select public.link_photo(1, pg_temp.f(1, 'a'), pg_temp.f(1, 'b'), pg_temp.f(1, 'af'), pg_temp.f(1, 'bf'));
select pg_temp.be(2), public.link_photo(1, pg_temp.f(2, 'a'), pg_temp.f(2, 'b'), pg_temp.f(2, 'af'), pg_temp.f(2, 'bf'));
select pg_temp.ok('確かめていない写真だけが、あとで見る列に入る', (select array_agg(name order by name) = array(select pg_temp.f(2, k) from unnest(array['a', 'af', 'b', 'bf']) k) from app.photo_checks where ok is null));
select pg_temp.ok('合言葉がちがうと渡さない', public.photo_due('x') is null);
select pg_temp.ok('合言葉が合えば渡す。すぐには2回渡さない', array_length(public.photo_due((select hook from app.push_config)), 1) = 4 and public.photo_due((select hook from app.push_config)) = '{}');
select pg_temp.ok('裏だけがだめなら、裏とそのフィルム版だけ外れる', (select array_agg(x order by x) from unnest(public.photo_judge(pg_temp.f(2, 'bf'), false, 0.9)) x) = array[pg_temp.f(2, 'b'), pg_temp.f(2, 'bf')]
  );
select pg_temp.ok('表は残る', (select photo = pg_temp.f(2, 'a') and film = pg_temp.f(2, 'af') and back is null and film_back is null from app.link_members where user_id = pg_temp.u(2)));
select public.photo_judge(pg_temp.f(2, 'a'), false, 0.9);
select pg_temp.ok('表がだめなら、撮っていないことになる', (select photo is null and film is null and photo_take is null from app.link_members where user_id = pg_temp.u(2)));
select pg_temp.ok('ほかの人の写真はそのまま', (select photo is not null and back is not null from app.link_members where user_id = pg_temp.u(1)));
rollback;
