-- つつくの決まりを確かめる。最後に全部取り消すので、データも通知も残らない（通知は取り消すと送られない）。
-- 使い方: 全部の migrations を流したテスト用サーバーで psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/poke.sql
\set QUIET on
begin;
create function pg_temp.ok(name text, good boolean) returns void language plpgsql as $$
begin if good is not true then raise exception 'NG  %', name; end if; raise notice 'ok  %', name; end $$;
create function pg_temp.u(n int) returns uuid language sql as $$ select ('00000000-0000-4000-8000-00000000000' || n)::uuid $$;
create function pg_temp.be(n int) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text, true), set_config('request.jwt.claim.sub', pg_temp.u(n)::text, true); select $$;
create function pg_temp.fails(q text) returns text language plpgsql as $$ begin execute q; return null; exception when others then return sqlerrm; end $$;
-- n が m をつつく。できなければ理由
create function pg_temp.poke(n int, m int) returns text language plpgsql as $$ begin perform pg_temp.be(n); return pg_temp.fails(format('select public.poke(%L)', pg_temp.u(m))); end $$;
create function pg_temp.take() returns jsonb language sql as $$ select public.push_take(hook) -> 'jobs' from app.push_config $$;
create function pg_temp.why(n int, m int) returns text language plpgsql as $$ begin perform pg_temp.be(n); return public.poke_state() -> 'block' ->> pg_temp.u(m)::text; end $$;

-- 夜でもテストできるように、時計だけを「夜ではない」ことにする（夜の決まりは最後に確かめる）
create temp table src as select pg_get_functiondef('app.poke_block(uuid,uuid)'::regprocedure) as def;
do $$ begin execute (select replace(def, '< 7', '< 0') from src); end $$;

insert into auth.users (id, email) select pg_temp.u(n), 'poke' || n || '@example.com' from generate_series(1, 8) n;
select pg_temp.be(n), public.create_profile('ひと' || n, 'poke_test_' || n, 5, 3, '#12B886') from generate_series(1, 8) n;
select app.befriend(pg_temp.u(1), pg_temp.u(n)) from generate_series(2, 7) n;
update app.push_config set public_key = 'pub', private_key = 'priv';
select pg_temp.be(1), public.web_push_add('https://web.push.apple.com/abc', repeat('A', 87), repeat('B', 22));

select pg_temp.ok('友達でない人はつつけない', pg_temp.poke(8, 1) = 'not_friends');
select pg_temp.ok('つつける', pg_temp.why(2, 1) is null and pg_temp.poke(2, 1) is null);
select pg_temp.ok('同じ人は1日1回', pg_temp.poke(2, 1) = 'poke_done' and pg_temp.why(2, 1) = 'done');
create temp table t1 as select pg_temp.take() as j;
select pg_temp.ok('名前つきの通知が1通', jsonb_array_length(j) = 1 and j -> 0 -> 'msg' ->> 'title' = 'ひと2からつつかれてます' and (j -> 0 -> 'msg' ->> 'count')::int = 1) from t1;
select pg_temp.ok('同じ通知は2回渡さない', jsonb_array_length(pg_temp.take()) = 0);
select pg_temp.be(1);
select pg_temp.ok('お知らせに出る', public.poke_state() -> 'got' -> 0 ->> 'from' = pg_temp.u(2)::text);

select pg_temp.ok('3人目までつつける', pg_temp.poke(3, 1) is null and pg_temp.poke(4, 1) is null);
select pg_temp.ok('3人目までは1人ずつ', jsonb_array_length(pg_temp.take()) = 2);
select pg_temp.ok('4・5人目もつつける', pg_temp.poke(5, 1) is null and pg_temp.poke(6, 1) is null);
select pg_temp.ok('4人目からはすぐには送らない', jsonb_array_length(pg_temp.take()) = 0);
update app.push_queue set due = due - interval '31 minutes';
create temp table t2 as select pg_temp.take() as j;
select pg_temp.ok('30分後にまとめて1通', jsonb_array_length(j) = 1 and j -> 0 -> 'msg' ->> 'title' = 'さらに2人からつつかれました' and j -> 0 -> 'msg' ->> 'body' like '合計5人が%') from t2;

-- スマホアプリ版の通知（Expo）
create function pg_temp.sent() returns jsonb language sql as $$ select coalesce(jsonb_agg(m), '[]') from net.http_request_queue r, jsonb_array_elements(convert_from(r.body, 'utf8')::jsonb) m where r.url like 'https://exp.host/%' $$;
select pg_temp.be(2), public.poke_token('ExponentPushToken[two]', true), public.push_token_add('ExponentPushToken[near-only]');
select pg_temp.ok('アプリの人をつつける', pg_temp.poke(1, 2) is null);
select pg_temp.ok('Web版の届け先がなければ、送る係には渡さない', jsonb_array_length(pg_temp.take()) = 0);
select pg_temp.ok('アプリには、つつくをオンにしたスマホだけに1通', jsonb_array_length(pg_temp.sent()) = 1 and pg_temp.sent() -> 0 ->> 'to' = 'ExponentPushToken[two]'
  and pg_temp.sent() -> 0 ->> 'title' = 'ひと1からつつかれてます' and pg_temp.sent() -> 0 -> 'data' ->> 'id' = pg_temp.u(1)::text);
select app.near_push(pg_temp.u(2), pg_temp.u(1));
select pg_temp.ok('近くの通知は、近くをオンにしたスマホだけ', (select count(*) = 1 and bool_and(m ->> 'to' = 'ExponentPushToken[near-only]') from jsonb_array_elements(pg_temp.sent()) m where m -> 'data' ->> 'kind' = 'near'));
select pg_temp.be(2), public.push_token_add('ExponentPushToken[two]'), public.poke_token('ExponentPushToken[two]', false);
select pg_temp.ok('つつくをオフにしても、近くはオンのまま', (select near and not poke from app.push_tokens where token = 'ExponentPushToken[two]'));
select pg_temp.be(2), public.poke_token('ExponentPushToken[two]', true);
select pg_temp.be(3), public.poke_token('ExponentPushToken[two]', true);
select pg_temp.ok('同じスマホで別の人が入ったら、前の人の設定は引き継がない', (select user_id = pg_temp.u(3) and poke and not near from app.push_tokens where token = 'ExponentPushToken[two]'));
select pg_temp.be(2), public.poke_token('ExponentPushToken[two]', false);
select pg_temp.ok('人の届け先はオフにできない', exists (select 1 from app.push_tokens where token = 'ExponentPushToken[two]' and poke));

select pg_temp.be(1), public.poke_rest(true);
select pg_temp.ok('つつかれ休みの人はつつけない', pg_temp.poke(7, 1) = 'poke_rest');
select pg_temp.be(1), public.poke_rest(false);
select pg_temp.ok('休みをやめるとつつける', pg_temp.poke(7, 1) is null);
with p as (insert into app.posts (title) values ('') returning id) insert into app.post_people (post_id, user_id, pos) select id, pg_temp.u(1), 0 from p;
update app.push_queue set due = due - interval '31 minutes';
select pg_temp.ok('撮ったあとは、残りの通知を送らない', jsonb_array_length(pg_temp.take()) = 0);
select pg_temp.ok('送らなかった通知は列に残らない', not exists (select 1 from app.push_queue where to_id = pg_temp.u(1)));
delete from app.pokes where from_id = pg_temp.u(2);
select pg_temp.ok('もう撮った人はつつけない', pg_temp.poke(2, 1) = 'poke_posted');
select pg_temp.ok('合言葉が違うと何も渡さない', public.push_take('x') is null);
do $$ begin execute (select replace(def, '< 7', '< 24') from src); end $$;
select pg_temp.ok('夜はつつけない', pg_temp.poke(1, 2) = 'poke_night');

select pg_temp.be(3);
select pg_temp.ok('変な届け先は受けつけない', pg_temp.fails(format('select public.web_push_add(%L, %L, %L)', 'https://example.com/x', repeat('A', 87), repeat('B', 22))) like '%check constraint%');
select public.web_push_drop('https://web.push.apple.com/abc');
select pg_temp.ok('人の届け先は消せない', exists (select 1 from app.web_push where user_id = pg_temp.u(1)));
select pg_temp.ok('まとめを送る予定が入っている', exists (select 1 from cron.job where jobname = 'push-due'));

set local role authenticated;
select pg_temp.ok('表を直接は読めない', pg_temp.fails('select * from app.push_config') like 'permission denied%');
select pg_temp.ok('送る係の関数は呼べない', pg_temp.fails($$select public.push_take('x')$$) like 'permission denied%' and pg_temp.fails($$select public.push_setup('x', 'y', 'z')$$) like 'permission denied%' and pg_temp.fails($$select public.push_gone('x', '{}')$$) like 'permission denied%');
set local role anon;
select pg_temp.ok('ログインしないと使えない', pg_temp.fails('select public.poke_state()') like 'permission denied%' and pg_temp.fails('select public.push_key()') like 'permission denied%');
rollback;
\echo 全部OK
