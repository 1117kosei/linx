-- チャットのメッセージの通知を確かめる。最後に全部取り消すので、データも通知も残らない（通知は取り消すと送られない）。
-- 使い方: 全部の migrations を流したテスト用サーバーで psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/chat_push.sql
\set QUIET on
begin;
create function pg_temp.ok(name text, good boolean) returns void language plpgsql as $$
begin if good is not true then raise exception 'NG  %', name; end if; raise notice 'ok  %', name; end $$;
create function pg_temp.u(n int) returns uuid language sql as $$ select ('00000000-0000-4000-8000-00000000000' || n)::uuid $$;
create function pg_temp.be(n int) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text, true), set_config('request.jwt.claim.sub', pg_temp.u(n)::text, true); select $$;
create function pg_temp.fails(q text) returns text language plpgsql as $$ begin execute q; return null; exception when others then return sqlerrm; end $$;
create function pg_temp.say(n int, m int, t text) returns void language plpgsql as $$ begin perform pg_temp.be(n); perform public.send_message(pg_temp.u(m), t); end $$;
create function pg_temp.take() returns jsonb language sql as $$ select public.push_take(hook) -> 'jobs' from app.push_config $$;
create function pg_temp.kicks() returns bigint language sql as $$ select count(*) from net.http_request_queue where url like '%/functions/v1/push' $$;
create function pg_temp.sent() returns jsonb language sql as $$ select coalesce(jsonb_agg(m), '[]') from net.http_request_queue r, jsonb_array_elements(convert_from(r.body, 'utf8')::jsonb) m where r.url like 'https://exp.host/%' $$;

insert into auth.users (id, email) select pg_temp.u(n), 'chat' || n || '@example.com' from generate_series(1, 4) n;
select pg_temp.be(n), public.create_profile('ひと' || n, 'chat_test_' || n, 5, 3, '#12B886') from generate_series(1, 4) n;
select app.befriend(pg_temp.u(1), pg_temp.u(2)), app.befriend(pg_temp.u(1), pg_temp.u(3)), app.befriend(pg_temp.u(2), pg_temp.u(3));
update app.push_config set public_key = 'pub', private_key = 'priv';

select pg_temp.say(2, 1, 'まだオフ');
select pg_temp.ok('通知をオンにしていない人には、何も送らず、何もためない', pg_temp.kicks() = 0 and not exists (select 1 from app.push_queue));
select pg_temp.be(1), public.web_push_add('https://web.push.apple.com/abc', repeat('A', 87), repeat('B', 22));

select pg_temp.say(2, 1, ' やっほー ');
select pg_temp.ok('届いたらすぐ送る係を呼ぶ', pg_temp.kicks() = 1);
create temp table t1 as select pg_temp.take() as j;
select pg_temp.ok('名前と本文の通知が1通、押すとその人とのチャット', jsonb_array_length(j) = 1 and j -> 0 -> 'msg' = jsonb_build_object('kind', 'chat', 'id', pg_temp.u(2), 'tag', 'chat-' || pg_temp.u(2), 'title', 'ひと2', 'body', 'やっほー')) from t1;
select pg_temp.ok('送ったら本文は列に残らない', not exists (select 1 from app.push_queue) and jsonb_array_length(pg_temp.take()) = 0);
select pg_temp.say(2, 1, repeat('あ', 500));
select pg_temp.ok('長い本文は120文字まで', pg_temp.take() -> 0 -> 'msg' ->> 'body' = repeat('あ', 120) || '…');
select pg_temp.say(1, 2, '自分から');
select pg_temp.ok('送った本人には届かない', jsonb_array_length(pg_temp.take()) = 0);

-- 見ている間
select pg_temp.be(1), public.chat_look(pg_temp.u(2));
select pg_temp.say(2, 1, '見てる'), pg_temp.say(3, 1, 'こっちは見てない');
create temp table t2 as select pg_temp.take() as j;
select pg_temp.ok('見ているチャットは通知しない。ほかのチャットは通知する', jsonb_array_length(j) = 1 and j -> 0 -> 'msg' ->> 'title' = 'ひと3') from t2;
update app.chat_looks set at = at - interval '36 seconds';
select pg_temp.say(2, 1, 'しばらく合図がない');
select pg_temp.ok('閉じたことが届かなくても、少したてば通知する', jsonb_array_length(pg_temp.take()) = 1);
select pg_temp.be(1), public.chat_look(pg_temp.u(2)), public.chat_look(null);
select pg_temp.say(2, 1, '見るのをやめた');
select pg_temp.ok('見るのをやめたら通知する', jsonb_array_length(pg_temp.take()) = 1);

-- オフ
select pg_temp.be(1);
select pg_temp.ok('はじめはオン', (public.poke_state() ->> 'chat')::boolean);
select public.chat_push(false), public.chat_push(false);
select pg_temp.ok('オフにできる', not (public.poke_state() ->> 'chat')::boolean);
select pg_temp.say(2, 1, 'オフ');
select pg_temp.ok('オフの人には送らない', jsonb_array_length(pg_temp.take()) = 0);
select pg_temp.be(1), public.chat_push(true);

-- 今日もう撮った・つつかれ休みでも、メッセージは届く
select public.poke_rest(true);
with p as (insert into app.posts (title) values ('') returning id) insert into app.post_people (post_id, user_id, pos) select id, pg_temp.u(1), 0 from p;
select pg_temp.say(2, 1, '休みでも');
update app.push_queue set day = day - 1;
select pg_temp.ok('つつくの決まり（休み・撮った・日が変わった）は、メッセージには関係ない', jsonb_array_length(pg_temp.take()) = 1);

-- グループ
select app.tell_chat(array[pg_temp.u(1), pg_temp.u(2), pg_temp.u(4)], pg_temp.u(2), 'みんなへ', '00000000-0000-4000-8000-0000000000aa', 'なかよし');
create temp table t3 as select pg_temp.take() as j;
select pg_temp.ok('グループは、名前がグループ名、本文に送った人', jsonb_array_length(j) = 1 and j -> 0 -> 'msg' ->> 'title' = 'なかよし' and j -> 0 -> 'msg' ->> 'body' = 'ひと2: みんなへ' and j -> 0 -> 'msg' ->> 'id' = '00000000-0000-4000-8000-0000000000aa') from t3;
select app.tell_chat(array[pg_temp.u(1)], pg_temp.u(4), '友達ではない人から', '00000000-0000-4000-8000-0000000000aa', 'なかよし');
select pg_temp.ok('グループなら、友達でない人の発言も届く', jsonb_array_length(pg_temp.take()) = 1);

-- スマホアプリ版
select pg_temp.be(3), public.poke_token('ExponentPushToken[three]', true), public.push_token_add('ExponentPushToken[near-only]');
select pg_temp.say(1, 3, 'アプリへ');
select pg_temp.ok('Web版の届け先がなければ、送る係には渡さない', jsonb_array_length(pg_temp.take()) = 0);
select pg_temp.ok('アプリには、通知をオンにしたスマホだけに1通', jsonb_array_length(m) = 1 and m -> 0 ->> 'to' = 'ExponentPushToken[three]' and m -> 0 ->> 'body' = 'アプリへ' and m -> 0 ->> 'channelId' = 'chat'
  and m -> 0 -> 'data' = jsonb_build_object('kind', 'chat', 'id', pg_temp.u(1)) and not m -> 0 ? 'badge') from pg_temp.sent() m;

-- 送る前に関係が変わった・古い
select pg_temp.say(2, 1, '古い');
update app.push_queue set due = due - interval '61 minutes';
select pg_temp.ok('1時間たったものは送らない', jsonb_array_length(pg_temp.take()) = 0);
select pg_temp.say(2, 1, 'このあとブロック');
select pg_temp.be(1), public.block_person(pg_temp.u(2));
select pg_temp.ok('ブロックしたら送らない', jsonb_array_length(pg_temp.take()) = 0);
select app.tell_chat(array[pg_temp.u(1)], pg_temp.u(2), 'x', '00000000-0000-4000-8000-0000000000aa', 'なかよし');
select pg_temp.ok('ブロックした相手の発言は、グループでも通知しない', not exists (select 1 from app.push_queue));

set local role authenticated;
select pg_temp.ok('アプリから直接は通知を送れない・読めない', pg_temp.fails($$select app.tell_chat('{}', null, 'x')$$) like 'permission denied%' and pg_temp.fails('select * from app.chat_looks') like 'permission denied%' and pg_temp.fails('select * from app.chat_quiet') like 'permission denied%');
set local role anon;
select pg_temp.ok('ログインしないと使えない', pg_temp.fails('select public.chat_look(null)') like 'permission denied%' and pg_temp.fails('select public.chat_push(true)') like 'permission denied%');
rollback;
\echo 全部OK
