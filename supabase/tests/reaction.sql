-- 誕生日の数字の反応が、写っている人だけに見えるかを確かめる。最後に全部取り消すので、データは残らない。
-- 使い方: 全部の migrations を流したテスト用サーバーで psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/reaction.sql
\set QUIET on
begin;
create function pg_temp.ok(name text, good boolean) returns void language plpgsql as $$
begin if good is not true then raise exception 'NG  %', name; end if; raise notice 'ok  %', name; end $$;
create function pg_temp.u(n int) returns uuid language sql as $$ select ('00000000-0000-4000-8000-00000000001' || n)::uuid $$;
create function pg_temp.be(n int) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text, true), set_config('request.jwt.claim.sub', pg_temp.u(n)::text, true); select $$;
create function pg_temp.fails(q text) returns text language plpgsql as $$ begin execute q; return null; exception when others then return sqlerrm; end $$;
create function pg_temp.post() returns uuid language sql as $$ select '00000000-0000-4000-8000-0000000000ff'::uuid $$;
create function pg_temp.got(n int) returns jsonb language plpgsql as $$ begin perform pg_temp.be(n); return public.linx_state() -> 'posts' -> 0 -> 'reactions'; end $$;
create function pg_temp.react(n int, shape text, x real default null, y real default null) returns text language plpgsql as $$ begin perform pg_temp.be(n);
  return pg_temp.fails(format('select public.react(%L, %L, %L::real, %L::real)', pg_temp.post(), shape, x, y)); end $$;

-- 1と2が写っている投稿。3と4は1の友達、5は2だけの友達、6はだれとも友達でない
insert into auth.users (id, email) select pg_temp.u(n), 'react' || n || '@example.com' from generate_series(1, 6) n;
select pg_temp.be(n), public.create_profile('ひと' || n, 'react_test_' || n, n, 10 + n, '#12B886') from generate_series(1, 6) n;
select app.befriend(pg_temp.u(a), pg_temp.u(b)) from (values (1, 2), (1, 3), (1, 4), (2, 5)) t(a, b);
insert into app.posts (id) values (pg_temp.post());
insert into app.post_people (post_id, user_id, pos, photo) select pg_temp.post(), pg_temp.u(n), n, 'link/test/' || n || '.jpg' from generate_series(1, 2) n;

select pg_temp.ok('友達は送れる', pg_temp.react(3, 'birth', 0.2, 0.7) is null and pg_temp.react(5, 'birth', 0.5, 0.5) is null);
select pg_temp.ok('友達でない人は送れない', pg_temp.react(6, 'birth', 0.5, 0.5) = 'not_found');
select pg_temp.ok('写真の外には置けない', pg_temp.react(4, 'birth', 1.2, 0.5) is not null);
select pg_temp.ok('知らない形は送れない', pg_temp.react(4, 'skull', 0.2, 0.5) is not null);
select pg_temp.ok('写っている人には全員分', jsonb_array_length(pg_temp.got(1)) = 2 and jsonb_array_length(pg_temp.got(2)) = 2);
select pg_temp.ok('場所と月日が届く', pg_temp.got(1) @> format('[{"who": "%s", "month": 3, "day": 13}]', pg_temp.u(3))::jsonb and abs((pg_temp.got(1) -> 0 ->> 'x')::real - 0.2) < 0.001);
select pg_temp.ok('友達でない人からの数字にも月日がある', pg_temp.got(1) @> format('[{"who": "%s", "month": 5, "day": 15}]', pg_temp.u(5))::jsonb);
select pg_temp.ok('送った人には自分の数字だけ', jsonb_array_length(pg_temp.got(3)) = 1 and pg_temp.got(3) -> 0 ->> 'who' = pg_temp.u(3)::text);
select pg_temp.ok('ほかの人には、数字も人数も届かない', pg_temp.got(4) = '[]'::jsonb);
update app.reactions set created_at = now() - interval '1 hour';
select pg_temp.ok('送り直すと、増えずに動く。時刻はそのまま', pg_temp.react(3, 'birth', 0.9, 0.1) is null and jsonb_array_length(pg_temp.got(3)) = 1
  and abs((pg_temp.got(3) -> 0 ->> 'x')::real - 0.9) < 0.001 and (pg_temp.got(3) -> 0 ->> 'at')::timestamptz < now());
select pg_temp.be(4), public.react(pg_temp.post(), 'heart');
select pg_temp.ok('前の版のハートも送れて、月日は渡さない', pg_temp.got(1) @> '[{"shape": "heart"}]' and not exists (select 1 from jsonb_array_elements(pg_temp.got(1)) r where r ->> 'shape' = 'heart' and r ? 'month'));
select pg_temp.ok('取り消せる', pg_temp.react(3, null) is null and pg_temp.got(3) = '[]'::jsonb and jsonb_array_length(pg_temp.got(1)) = 2);
insert into app.blocks (who, target) values (pg_temp.u(1), pg_temp.u(4));
select pg_temp.ok('ブロックした人の反応は見えない', jsonb_array_length(pg_temp.got(1)) = 1);
select pg_temp.ok('ログインしないと呼べない', not has_function_privilege('anon', 'public.react(uuid, text, real, real)', 'execute') and has_function_privilege('authenticated', 'public.react(uuid, text, real, real)', 'execute'));
rollback;
