-- 近くにいる友達のお知らせの決まりを確かめる。最後に全部取り消すので、データも通知も残らない（通知は取り消すと送られない）。
-- 使い方: 全部の migrations を流したテスト用サーバーで psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/near.sql
\set QUIET on
begin;
create function pg_temp.ok(name text, good boolean) returns void language plpgsql as $$
begin if good is not true then raise exception 'NG  %', name; end if; raise notice 'ok  %', name; end $$;
create function pg_temp.u(n int) returns uuid language sql as $$ select ('00000000-0000-4000-8000-00000000000' || n)::uuid $$;
-- その人としてログインする
create function pg_temp.be(n int) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text, true), set_config('request.jwt.claim.sub', pg_temp.u(n)::text, true); select $$;
create function pg_temp.say(n int, lat float8, lng float8) returns void language plpgsql as $$ begin perform pg_temp.be(n); perform public.near_report(lat, lng); end $$;
create function pg_temp.pick(n int, m int, on_ boolean) returns void language plpgsql as $$ begin perform pg_temp.be(n); perform public.near_pick(pg_temp.u(m), on_); end $$;
-- 送るはずの通知の数（宛先ごと）
create function pg_temp.sent(n int) returns bigint language sql as $$
  select count(*) from net.http_request_queue q, jsonb_array_elements(convert_from(q.body, 'utf8')::jsonb) m where m ->> 'to' = 'ExponentPushToken[near' || n || ']' $$;
create function pg_temp.fails(q text) returns text language plpgsql as $$ begin execute q; return null; exception when others then return sqlerrm; end $$;

insert into auth.users (id, email) select pg_temp.u(n), 'near' || n || '@example.com' from generate_series(1, 4) n;
select pg_temp.be(n), public.create_profile('ひと' || n, 'near_test_' || n, 5, 3, '#12B886'), public.push_token_add('ExponentPushToken[near' || n || ']') from generate_series(1, 4) n;
select app.befriend(pg_temp.u(1), pg_temp.u(2)), app.befriend(pg_temp.u(1), pg_temp.u(3));

select pg_temp.be(1);
select pg_temp.ok('友達でない人はオンにできない', pg_temp.fails(format('select public.near_pick(%L, true)', pg_temp.u(4))) = 'not_friends');

-- 渋谷駅。片方だけオン
select pg_temp.pick(1, 2, true), pg_temp.say(1, 35.6581234, 139.7017456), pg_temp.say(2, 35.6581234, 139.7017456);
select pg_temp.ok('片方だけのオンでは知らせない・位置も持たない', pg_temp.sent(1) + pg_temp.sent(2) = 0 and not exists (select 1 from app.near_spots where user_id in (pg_temp.u(1), pg_temp.u(2))));

-- おたがいにオン。遠いとき（約1.2km）
select pg_temp.pick(2, 1, true), pg_temp.say(1, 35.6581234, 139.7017456), pg_temp.say(2, 35.6690, 139.7030);
select pg_temp.ok('遠いと知らせない', pg_temp.sent(1) + pg_temp.sent(2) = 0);
select pg_temp.ok('くわしい位置は持たない（丸める）', (select lat = 35.658 and lng = 139.702 from app.near_spots where user_id = pg_temp.u(1)));

-- 近づいた
select pg_temp.say(2, 35.6590, 139.7020);
select pg_temp.ok('近いと2人に1通ずつ', pg_temp.sent(1) = 1 and pg_temp.sent(2) = 1);
select pg_temp.ok('通知に位置や距離が入らない', (select bool_and(m ->> 'body' ~ '^ひと[12]が近くにいるかも。会えたらリンクしよう$' and m -> 'data' ?& array['kind', 'id'] and (select count(*) from jsonb_object_keys(m -> 'data')) = 2
  and m::text !~ '35\.6|139\.7') from net.http_request_queue q, jsonb_array_elements(convert_from(q.body, 'utf8')::jsonb) m where m ->> 'to' like 'ExponentPushToken[near%'));
select pg_temp.ok('お知らせにも出る', public.near_state() -> 'hits' -> 0 ->> 'from' = pg_temp.u(1)::text);
select pg_temp.ok('アプリが受け取るものに位置がない', public.near_state()::text !~ 'lat|lng|35\.6');
select pg_temp.say(1, 35.6581, 139.7017), pg_temp.say(2, 35.6590, 139.7020);
select pg_temp.ok('同じ2人にくり返し知らせない', pg_temp.sent(1) = 1 and pg_temp.sent(2) = 1);

-- 友達3はオンだが、1は3をオンにしていない
select pg_temp.pick(3, 1, true), pg_temp.say(3, 35.6581, 139.7017);
select pg_temp.ok('オンにしていない友達のことは、どちらにも知らせない', pg_temp.sent(1) = 1 and pg_temp.sent(3) = 0);

update app.near_hits set at = at - interval '21 hours';
select pg_temp.say(2, 35.6590, 139.7020);
select pg_temp.ok('次の日はまた知らせる', pg_temp.sent(1) = 2 and pg_temp.sent(2) = 2);

-- 古い位置・オフ
update app.near_hits set at = at - interval '21 hours';
update app.near_spots set at = at - interval '61 minutes' where user_id = pg_temp.u(1);
select pg_temp.say(2, 35.6590, 139.7020);
select pg_temp.ok('1時間より前の位置は使わずに消す', pg_temp.sent(1) = 2 and not exists (select 1 from app.near_spots where user_id = pg_temp.u(1)));
select pg_temp.be(2), public.near_clear();
select pg_temp.ok('オフにするとすぐ消える', not exists (select 1 from app.near_spots where user_id = pg_temp.u(2)));
select pg_temp.say(1, 35.6581, 139.7017);
select pg_temp.ok('オフの人は見つからない', pg_temp.sent(1) = 2);

-- 友達をやめる
select pg_temp.say(2, 35.6900, 139.7000), pg_temp.be(1), public.block_person(pg_temp.u(2));
delete from app.blocks where who = pg_temp.u(1);
select app.befriend(pg_temp.u(1), pg_temp.u(2)), pg_temp.say(2, 35.6581, 139.7017);
select pg_temp.ok('友達をやめると、また友達になってもオンは戻らない', pg_temp.sent(1) = 2 and not exists (select 1 from app.near_picks where pg_temp.u(2) in (user_id, friend_id)));

-- 届け先
select pg_temp.be(4), public.push_token_drop('ExponentPushToken[near1]');
select pg_temp.ok('人の届け先は消せない', exists (select 1 from app.push_tokens where token = 'ExponentPushToken[near1]'));
select public.push_token_add('ExponentPushToken[near1]');
select pg_temp.ok('同じスマホで別の人がログインしたら、届け先はその人だけになる', (select user_id from app.push_tokens where token = 'ExponentPushToken[near1]') = pg_temp.u(4));
select pg_temp.ok('古い位置を消す予定が入っている', exists (select 1 from cron.job where jobname = 'near-clean'));

-- 直接はさわれない
set local role authenticated;
select pg_temp.ok('表を直接は読めない', pg_temp.fails('select * from app.near_spots') like 'permission denied%');
select pg_temp.ok('中の関数は呼べない', pg_temp.fails(format('select app.near_push(%L, %L)', pg_temp.u(1), pg_temp.u(2))) like 'permission denied%');
set local role anon;
select pg_temp.ok('ログインしないと使えない', pg_temp.fails('select public.near_report(35, 139)') like 'permission denied%' and pg_temp.fails('select public.near_state()') like 'permission denied%');
rollback;
\echo 全部OK
