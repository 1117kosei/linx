// 他人のデータが見えないか・勝手に変えられないかを、本物の通信で確かめる。
// 使い方: cd mobile && SB_URL=... SB_KEY=... node ../supabase/tests/security.mjs （テスト用のアカウントができるので、テスト用サーバーで動かす）
import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';
const { createClient } = createRequire(process.cwd() + '/')('@supabase/supabase-js');

const { SB_URL, SB_KEY } = process.env;
const run = randomBytes(3).toString('hex');
let bad = 0;
const check = (name, ok, got) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'NG  '} ${name}${ok ? '' : ` -> ${JSON.stringify(got)}`}`); };
const client = () => createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });
const JPG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64');

async function person(name) {
  const c = client();
  const { data, error } = await c.auth.signUp({ email: `${name}.${run}@${process.env.SB_MAIL || "example.com"}`, password: 'test-password-1' });
  if (error) throw error;
  const call = async (fn, args) => { const r = await c.rpc(fn, args); return r.error ? { error: r.error.message } : r.data; };
  const made = await call('create_profile', { p_name: name, p_handle: `${name}_${run}`, p_month: 5, p_day: 3, p_color: '#12B886' });
  if (made?.error) throw new Error(made.error);
  return { c, call, id: data.user.id, st: () => call('linx_state') };
}
const [a, b, c, d] = await Promise.all(['aaa', 'bbb', 'ccc', 'ddd'].map(person));

// ---------- 友達になる ----------
const inviteA = (await a.st()).me.invite;
check('友達でない人は state に出ない', (await c.st()).friends.length === 0);
const found = await c.call('find_person', { p_handle: `aaa_${run}` });
check('IDでさがすと、誕生日・紹介文・招待の合言葉は出ない', found.id === a.id && !('month' in found) && !('bio' in found) && !('invite' in found), found);
check('友達になる前はチャットを送れない', !!(await c.call('send_message', { p_to: a.id, p_text: 'x' })).error);
check('IDからは申請だけ', (await c.call('request_friend', { p_id: a.id })) === 'sent' && (await c.st()).friends.length === 0);
check('申請が相手に届く', (await a.st()).requests[0]?.id === c.id);
check('申請した側は、自分で承認できない', !((await c.call('answer_request', { p_from: a.id, p_ok: true }))?.error) && (await c.st()).friends.length === 0);
await a.call('answer_request', { p_from: c.id, p_ok: false });
check('ことわると友達にならない', (await a.st()).friends.length === 0 && (await a.st()).requests.length === 0);
await b.call('accept_invite', { p_invite: inviteA });
check('招待URLからも申請だけ。OKするまで友達にならない', (await a.st()).friends.length === 0 && (await b.st()).friends.length === 0 && (await a.st()).requests[0]?.id === b.id);
await b.call('accept_invite', { p_invite: inviteA });
await b.call('answer_request', { p_from: a.id, p_ok: true });
check('招待URLを何度開いても、自分では承認できない', (await a.st()).friends.length === 0 && (await a.st()).requests.length === 1);
await a.call('answer_request', { p_from: b.id, p_ok: true });
check('OKしたら友達', (await a.st()).friends[0]?.id === b.id && (await a.st()).requests.length === 0);

// ---------- リンクして撮る ----------
let heard = 0, stolen = 0;
const listen = async (who, topic, hit) => {
  await who.c.realtime.setAuth();
  return new Promise((ok) => who.c.channel(topic, { config: { private: true } }).on('broadcast', { event: 'changed' }, hit).subscribe((s) => { if (s === 'SUBSCRIBED' || s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') ok(s); }));
};
const [own, spy] = await Promise.all([listen(b, `u:${b.id}`, () => heard++), listen(c, `u:${b.id}`, () => stolen++)]);
check('自分への知らせは受け取れる', own === 'SUBSCRIBED', own);
check('他人への知らせは受け取れない', spy !== 'SUBSCRIBED', spy);

const sa = await a.call('link_start');
await d.call('link_start');
await d.call('link_shake');
let s = await a.call('link_shake');
check('同時に振るとつながる', s.people.length === 2, s);
check('全員が押すまで撮れない', !!(await a.call('link_shoot')).error);
await a.call('link_ready', { p_ids: [a.id, d.id] });
await d.call('link_ready', { p_ids: [d.id] });
check('顔ぶれが違うと準備完了にならない', !!(await a.call('link_shoot')).error);
await b.call('link_start');
s = await b.call('link_join', { p_code: s.code });
check('番号で入れて、準備はやり直しになる', s.people.length === 3 && s.people.every((p) => !p.ready), s);
const three = [a.id, b.id, d.id];
await Promise.all([a, b, d].map((x) => x.call('link_ready', { p_ids: three })));
s = await b.call('link_state');
check('内カメはいつもあり、最初は外カメから', s.selfie === true && s.innerFirst === false, s);
await a.call('link_selfie', { p_on: false });
check('前の版のアプリからも、内カメはオフにできない', (await b.call('link_state')).selfie === true);
await a.call('link_inner_first', { p_on: true });
check('どちらから撮るかも、1人が変えると全員変わる', (await b.call('link_state')).innerFirst === true);
await c.call('link_inner_first', { p_on: false });
s = await b.call('link_state');
check('集まりにいない人は、撮る順番を変えられない', s.innerFirst === true, s);
s = await b.call('link_shoot');
check('カウント中や、写真がそろう前は、撮り直しに戻れない', (await d.call('link_again', { p_on: true })).error === 'not_ready');
check('カウント中は、撮る順番は変わらない', (await d.call('link_inner_first', { p_on: false })).innerFirst === true);
check('全員そろうと撮れる', s.take === 1 && !!s.shootAt, s);
await c.call('link_start');
check('撮りはじめたら入れない', !!(await c.call('link_join', { p_code: s.code })).error);
const path = (x) => `link/${s.id}/${x.id}/1.jpg`;
const back = (x) => `link/${s.id}/${x.id}/back.jpg`;
const film = (x) => `link/${s.id}/${x.id}/film.jpg`;
const put = (x, p) => x.c.storage.from('photos').upload(p, JPG, { contentType: 'image/jpeg' });
check('他人の場所に写真を置けない', !!(await put(c, path(a))).error);
check('部外者は集まりに写真を置けない', !!(await put(c, path(c))).error);
for (const x of [a, b, d]) {
  const r = await put(x, path(x));
  if (r.error) check('自分の写真を置ける', false, r.error.message);
  // a は裏（内カメ）も送る。b は前の版のアプリのまま（裏なし）、d は裏が撮れなかった
  if (x === a) await Promise.all([put(a, back(a)), put(a, film(a))]);
  await x.call('link_photo', { p_take: 1, p_path: path(x), ...(x === a ? { p_back: back(a), p_film: film(a) } : x === d ? { p_back: null } : {}) });
}
check('他人の写真を自分の裏にできない', !!(await d.call('link_photo', { p_take: 1, p_path: path(d), p_back: back(a) })).error);
check('他人の写真を、色をかけた自分の写真にできない', !!(await d.call('link_photo', { p_take: 1, p_path: path(d), p_film: film(a) })).error);
const shotOf = async (x, y) => (await x.call('link_state')).people.find((p) => p.id === y.id)?.shot;
check('フィルムの色は最初はなし', (await b.call('link_state')).film === false && (await shotOf(b, a)) === path(a));
await c.call('link_film', { p_on: true });
check('集まりにいない人は、フィルムの色を変えられない', (await b.call('link_state')).film === false);
await b.call('link_film', { p_on: true });
check('1人がフィルムにすると、全員の画面で変わる。色をかけた写真がない人はもとのまま', (await shotOf(d, a)) === film(a) && (await shotOf(a, b)) === path(b));
await d.call('link_film', { p_on: false });
check('フィルムはもとに戻せる', (await shotOf(b, a)) === path(a));
await a.call('link_film', { p_on: true });
s = await b.call('link_state');
check('投稿する前から、いっしょに撮る人には裏も届く', s.people.find((p) => p.id === a.id)?.back === back(a) && s.people.filter((p) => p.back).length === 1, s.people);
const look = async (x, p) => !(await x.c.storage.from('photos').createSignedUrl(p, 60)).error;
check('いっしょに撮る人は写真が見える', await look(a, path(b)));
// 撮ったあとに、内カメを表にする（自分の分だけ）
const sides = async (x, y) => { const p = (await x.call('link_state')).people.find((q) => q.id === y.id); return `${p.shot}|${p.back}`; };
check('最初は外カメが表', (await a.call('link_state')).innerFront === false);
await a.call('link_front', { p_inner: true });
await a.call('link_front', { p_inner: true });
check('内カメを表にすると、いっしょに撮った人の画面でも入れかわる。2回届いても同じ', (await a.call('link_state')).innerFront === true && (await b.call('link_state')).innerFront === false && (await sides(b, a)) === `${back(a)}|${film(a)}`, await sides(b, a));
await b.call('link_film', { p_on: false });
check('内カメを表にしても、フィルムの色は戻せる', (await sides(b, a)) === `${back(a)}|${path(a)}`, await sides(b, a));
await b.call('link_film', { p_on: true });
await a.call('link_front', { p_inner: false });
check('外カメに戻せる', (await sides(b, a)) === `${film(a)}|${back(a)}`, await sides(b, a));
await b.call('link_front', { p_inner: true });
await c.call('link_front', { p_inner: true });
check('内カメがない人や、集まりにいない人が選んでも変わらない', (await b.call('link_state')).innerFront === false && (await shotOf(a, b)) === path(b));
check('部外者には見えない（投稿前）', !(await look(c, path(b))));
await c.call('link_again', { p_on: true });
check('集まりにいない人は、撮り直しにできない', (await b.call('link_state')).again === false);
await b.call('link_again', { p_on: true });
check('1人が撮り直すを押すと、全員が撮る前の画面に戻る。写真は残っている', (await d.call('link_state')).again === true && (await shotOf(d, a)) === film(a));
await d.call('link_again', { p_on: false });
check('さっきの写真に戻れる', (await b.call('link_state')).again === false);
s = await a.call('link_post', { p_title: 'テスト' });
const again = await b.call('link_post', { p_title: '2回目' });
check('投稿は1つだけできる', !!s.postId && again.postId === s.postId, again);
const posted = (await b.st()).posts.find((p) => p.id === s.postId).people;
check('フィルムにして投稿すると、色をかけた写真が入る', posted.find((p) => p.id === a.id).photo === film(a) && posted.find((p) => p.id === b.id).photo === path(b), posted);
await b.call('link_film', { p_on: false });
check('投稿したあとは変わらない', (await shotOf(b, a)) === film(a));
await a.call('link_front', { p_inner: true });
const mine = async (x) => { const p = (await x.st()).posts.find((q) => q.id === s.postId).people.find((q) => q.id === a.id); return `${p.photo}|${p.back}`; };
check('だれかが先に投稿しても、閉じるまでは表を選べる', (await mine(b)) === `${back(a)}|${film(a)}`, await mine(b));
await a.call('link_front', { p_inner: false });
check('投稿したあとも、外カメに戻せる', (await mine(b)) === `${film(a)}|${back(a)}`, await mine(b));
const titles = async (x) => Object.fromEntries((await x.st()).posts.find((p) => p.id === s.postId).people.map((p) => [p.id, p.title]));
const backs = async (x) => (await x.st()).posts.find((p) => p.id === s.postId).people.filter((p) => p.back).map((p) => p.back).join();
check('投稿に裏が入る。裏がない人がいてもよい', (await backs(b)) === back(a) && (await look(b, back(a))), await backs(b));
let tt = await titles(a);
check('タイトルは1人ずつ別。付けていない人は空', tt[a.id] === 'テスト' && tt[b.id] === '2回目' && tt[d.id] === '', tt);
check('いっしょに撮った人どうしは友達になる', (await d.st()).friends.length === 2);
await a.call('link_leave');
const late = await d.call('link_state');
check('先に閉じた人がいても、残った人には全員の写真が見える', late.people.length === 3 && late.people.every((p) => p.shot), late);
await d.call('link_post', { p_title: 'あとから' });
tt = await titles(b);
check('あとからでも自分のタイトルだけ変わる', tt[a.id] === 'テスト' && tt[b.id] === '2回目' && tt[d.id] === 'あとから', tt);
await c.call('link_post', { p_title: 'いたずら' });
check('写っていない人はタイトルを変えられない', JSON.stringify(await titles(a)) === JSON.stringify(tt));
check('長すぎるタイトルは付けられない', !!(await d.call('link_post', { p_title: 'あ'.repeat(31) })).error);

// ---------- 見える・見えない ----------
check('友達でない人に投稿が見えない', (await c.st()).posts.length === 0);
check('友達でない人に写真が見えない（裏も）', !(await look(c, path(a))) && !(await look(c, back(a))));
check('写真の一覧も空', ((await c.c.storage.from('photos').list(`link/${sa.id}`)).data ?? []).length === 0);
check('反応できない', !!(await c.call('react', { p_post: s.postId, p_shape: 'heart' })).error);
check('コメントできない', !!(await c.call('add_comment', { p_post: s.postId, p_text: 'x' })).error);
await c.call('accept_invite', { p_invite: inviteA });
await a.call('answer_request', { p_from: c.id, p_ok: true });
let sc = await c.st();
check('友達になると見える', sc.posts.length === 1 && (await look(c, film(a))));
check('フィルムにする前のもとの写真は、友達にも見えない', !(await look(c, path(a))));
const theirs = async () => (await c.st()).posts.find((p) => p.id === s.postId).people.find((p) => p.id === a.id);
let t = await theirs();
check('内カメでいっしょに撮っていない人には、友達の裏が届かないし開けない', t.back === null && t.locked === true && !(await look(c, back(a))), t);
check('裏がない人は「見られない裏がある」とは出ない', sc.posts[0].people.filter((p) => p.locked).length === 1);
check('いっしょに写っている人は、自分が内カメで撮っていなくても見られる', (await backs(b)) === back(a) && (await look(b, back(a))));
check('友達の友達は名前だけ（誕生日は出ない）', sc.people.length === 2 && sc.people.every((p) => !('month' in p)), sc.people);
await c.call('react', { p_post: s.postId, p_shape: 'star' });
await a.call('add_comment', { p_post: s.postId, p_text: 'いいね' });
check('だれの反応かは写っている人にだけ', (await b.st()).posts[0].reactions[0].who === c.id);
await c.call('react', { p_post: s.postId, p_shape: 'birth', p_x: 0.2, p_y: 0.7 });
await c.call('react', { p_post: s.postId, p_shape: 'birth', p_x: 0.6, p_y: 0.3 });
let rs = (await b.st()).posts[0].reactions;
check('誕生日の数字は1人1個で、送り直すと動く', rs.length === 1 && Math.abs(rs[0].x - 0.6) < 1e-4 && rs[0].month === 5 && rs[0].day === 3, rs);
await b.call('react', { p_post: s.postId, p_shape: 'birth', p_x: 0.1, p_y: 0.1 });
rs = (await c.st()).posts[0].reactions;
check('写っていない人には、自分の数字しか届かない（人数もわからない）', rs.length === 1 && rs[0].who === c.id, rs);
check('写っている人には全員分届く', (await a.st()).posts[0].reactions.length === 2);
await b.call('react', { p_post: s.postId, p_shape: null });
check('写真の外には置けない', !!(await c.call('react', { p_post: s.postId, p_shape: 'birth', p_x: 1.5, p_y: 0.3 })).error);
await a.call('accept_invite', { p_invite: (await c.st()).me.invite });

await a.call('send_message', { p_to: b.id, p_text: 'ひみつの話' });
check('チャットが相手に届く', (await b.st()).messages.at(-1)?.text === 'ひみつの話');
check('チャットはほかの友達に見えない', !JSON.stringify([await c.st(), await d.st()]).includes('ひみつの話'));
await a.call('add_wish', { p_to: b.id, p_stamp: '🎂', p_text: 'おめでとう予約' });
const early = JSON.stringify(await b.st()).includes('おめでとう予約');
const bday = new Date(Date.now() + 9 * 36e5).toISOString().slice(5, 10) === '05-03';
check('寄せ書きは誕生日まで本人に見えない', early === bday);

// ---------- 直接さわれない ----------
const anon = client();
check('ログインしないと何も呼べない', !!(await anon.rpc('linx_state')).error && !!(await anon.rpc('find_person', { p_handle: `aaa_${run}` })).error);
for (const t of ['profiles', 'messages', 'posts']) check(`表 ${t} は直接読めない`, !!(await c.c.from(t).select('*')).error && !!(await c.c.schema('app').from(t).select('*')).error);
check('中の関数は直接呼べない', !!(await c.c.schema('app').rpc('befriend', { x: c.id, y: b.id })).error && !!(await c.c.rpc('befriend', { x: c.id, y: b.id })).error);

// ---------- 削除・ブロック ----------
await a.call('block_person', { p_id: c.id });
sc = await c.st();
check('ブロックすると投稿も友達も消える', sc.friends.length === 0 && sc.posts.length === 0, sc);
check('ブロックした人をさがせない・招待でも戻れない', (await c.call('find_person', { p_handle: `aaa_${run}` })) === null && !!(await c.call('accept_invite', { p_invite: inviteA })).error);
await b.call('unfriend', { p_id: a.id });
check('友達から削除するとチャットを送れない', !!(await a.call('send_message', { p_to: b.id, p_text: 'x' })).error);

// ---------- 投稿を消す（消した人の分だけなくなる） ----------
// ここまでで a と b は友達でなくなっている。d は両方の友達、e は a だけの友達
const e = await person('eee');
await e.call('accept_invite', { p_invite: inviteA });
await a.call('answer_request', { p_from: e.id, p_ok: true });
const files = async (x) => ((await x.c.storage.from('photos').list(`link/${sa.id}/${x.id}`)).data ?? []).length;
const drop = (x) => x.call('delete_post', { p_post: s.postId });
const count = async (...xs) => (await Promise.all(xs.map((x) => x.st()))).map((x) => x.posts.length).join('');
check('写っていない人は投稿を消せない', !!(await drop(e))?.error && !!(await drop(c))?.error && (await count(a, b, d, e)) === '1111');
await a.call('set_pins', { p_pins: [s.postId] });
check('自分の投稿を消せる', !(await drop(a))?.error);
check('消した人と、その人だけの友達から消えて、ほかの人のは残る', (await count(a, b, d, e)) === '0110', await count(a, b, d, e));
check('ピン留めからも外れて、もう付けられない', (await a.st()).me.pins.length === 0 && !!(await a.call('set_pins', { p_pins: [s.postId] })).error);
check('残った人には、消した人の写真が見える。タイトルは消える', (await look(b, film(a))) && (await titles(b))[a.id] === '' && (await titles(b))[d.id] === 'あとから');
check('消した人とその人だけの友達は、ほかの人の写真を見られない', !(await look(a, path(b))) && !(await look(e, path(b))));
check('消した人は、もう反応もコメントもできない', !!(await a.call('react', { p_post: s.postId, p_shape: 'heart' })).error && !!(await a.call('add_comment', { p_post: s.postId, p_text: 'x' })).error);
check('2回は消せない', !!(await drop(a))?.error);
check('だれかの投稿が残っているうちは、写真のファイルを消せない', !(await a.c.storage.from('photos').remove([path(a), path(b)])).data?.length && (await files(a)) === 3);
await drop(b);
check('まだ1人残っている', (await count(a, b, d)) === '001' && (await b.call('photo_trash')).length === 0);
await drop(d);
const trash = await d.call('photo_trash');
check('全員が消したら、写真も消す。ほかの人にはできない', trash.length === 5 && (await a.call('photo_trash')).length === 0 && !(await a.c.storage.from('photos').remove(trash)).data?.length, trash);
await d.c.storage.from('photos').remove(trash);
check('写真そのものも、裏もふくめて全員分なくなる', (await d.call('photo_trash')).length === 0 && !(await look(a, path(a))) && (await files(a)) === 0);
check('友達のままでいる', (await d.st()).friends.length === 2);

// ---------- 裏は、内カメでいっしょに撮った人の分だけ ----------
// x と y の2人で撮る。内カメは x と、both なら y も
const duo = async (x, y, both) => {
  await Promise.all([x.call('link_leave'), y.call('link_leave')]);
  const l = await x.call('link_start');
  await y.call('link_start');
  await y.call('link_join', { p_code: l.code });
  await Promise.all([x, y].map((z) => z.call('link_ready', { p_ids: [x.id, y.id] })));
  const { take } = await x.call('link_shoot');
  const at = (z, n) => `link/${l.id}/${z.id}/${n}.jpg`;
  await Promise.all([put(x, at(x, 1)), put(x, at(x, 'back')), put(y, at(y, 1)), both && put(y, at(y, 'back'))]);
  await x.call('link_photo', { p_take: take, p_path: at(x, 1), p_back: at(x, 'back') });
  await y.call('link_photo', { p_take: take, p_path: at(y, 1), p_back: both ? at(y, 'back') : null });
  return { post: (await x.call('link_post', { p_title: '' })).postId, back: at(x, 'back') };
};
const one = await duo(d, e);
const seesD = async () => { const p = (await a.st()).posts.find((q) => q.id === one.post)?.people.find((q) => q.id === d.id); return `${p?.back === one.back} ${p?.locked} ${await look(a, one.back)}`; };
check('撮る前は、友達の裏が見られない', (await seesD()) === 'false true false', await seesD());
await duo(a, e, true);
check('ほかの人と撮っただけでは、見られない', (await seesD()) === 'false true false', await seesD());
await duo(d, a);
check('いっしょに撮っても、自分が内カメなしなら見られない', (await seesD()) === 'false true false', await seesD());
const two = await duo(a, d, true);
check('内カメでいっしょに撮ると、その人のほかの投稿の裏も見られる', (await seesD()) === 'true false true', await seesD());
check('まだいっしょに撮っていない友達には、暗いまま', (await b.st()).posts.find((q) => q.id === one.post).people.find((q) => q.id === d.id).locked === true);
await a.call('delete_post', { p_post: two.post });
check('その投稿を消すと、また見られなくなる', (await seesD()) === 'false true false', await seesD());

await new Promise((r) => setTimeout(r, 500));
check('知らせが本人に届いた', heard > 0 && stolen === 0, { heard, stolen });
console.log(bad ? `\n${bad}件 失敗` : '\n全部OK');
process.exit(bad ? 1 : 0);
