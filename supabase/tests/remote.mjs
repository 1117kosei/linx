// 遠隔リンク（呼ぶ・出る・撮る）の決まりを、本物の通信で確かめる。使い方は security.mjs と同じ（テスト用サーバーで動かす）
import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';
const { createClient } = createRequire(process.cwd() + '/')('@supabase/supabase-js');

const { SB_URL, SB_KEY } = process.env;
const run = randomBytes(3).toString('hex');
let bad = 0;
const check = (name, ok, got) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'NG  '} ${name}${ok ? '' : ` -> ${JSON.stringify(got)}`}`); };
const JPG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64');

async function person(name) {
  const c = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });
  const { data, error } = await c.auth.signUp({ email: `${name}.${run}@${process.env.SB_MAIL || 'example.com'}`, password: 'test-password-1' });
  if (error) throw error;
  const call = async (fn, args) => { const r = await c.rpc(fn, args); return r.error ? { error: r.error.message } : r.data; };
  const made = await call('create_profile', { p_name: name, p_handle: `${name}_${run}`, p_month: 5, p_day: 3, p_color: '#12B886' });
  if (made?.error) throw new Error(made.error);
  return { c, call, id: data.user.id, st: () => call('linx_state'), far: () => call('remote_state'), beat: () => call('remote_beat') };
}
const [a, b, c, d] = await Promise.all(['ra', 'rb', 'rc', 'rd'].map(person));
const invite = (await a.st()).me.invite;
for (const x of [b, c]) {
  await x.call('accept_invite', { p_invite: invite });
  await a.call('answer_request', { p_from: x.id, p_ok: true });
}

/** 2人の準備ができたところから、撮って投稿するまで */
async function shoot(s, x, y, selfie) {
  for (const p of [x, y]) await p.call('link_ready', { p_ids: [x.id, y.id] });
  const t = await y.call('link_shoot');
  for (const p of [x, y]) {
    const at = (n) => `link/${s.id}/${p.id}/${n}${t.take}.jpg`;
    for (const n of selfie ? ['f', 'b'] : ['f']) await p.c.storage.from('photos').upload(at(n), JPG, { contentType: 'image/jpeg' });
    await p.call('link_photo', { p_take: t.take, p_path: at('f'), p_back: selfie ? at('b') : null });
  }
  return x.call('link_post', { p_title: 'テスト' });
}

// ---------- 呼べる人 ----------
check('友達でない人は呼べない', (await d.call('remote_call', { p_to: a.id })).error === 'not_friends');
check('会ってリンクしていない友達は呼べない', (await a.call('remote_call', { p_to: b.id })).error === 'remote_meet' && (await a.far()).block[b.id] === 'meet');
const m = await a.call('link_start');
await b.call('link_join', { p_code: m.code });
await shoot(m, a, b);
await Promise.all([a, b].map((x) => x.call('link_leave')));
check('会って1回リンクすると呼べるようになる', (await a.far()).block[b.id] === null && (await b.far()).block[a.id] === null && (await a.far()).block[c.id] === 'meet', await a.far());

// ---------- 呼ぶ・やめる・ことわる ----------
let s = await a.call('remote_call', { p_to: b.id });
check('呼ぶと、相手がまだいない集まりができる', s.people.length === 1 && s.call.status === 'calling' && s.call.other === b.id, s);
let call = (await b.far()).calls[0];
check('相手に呼び出しが届く', call?.from === a.id && call.here === true, call);
check('呼び出しは、ほかの友達には見えない', (await c.far()).calls.length === 0);
check('ほかの人は出られない', (await c.call('remote_answer', { p_call: call.id, p_ok: true })).error === 'call_ended');
check('呼んだ本人は、自分では出られない', (await a.call('remote_answer', { p_call: call.id, p_ok: true })).error === 'call_ended');
await c.call('link_start');
check('番号では遠隔の集まりに入れない', (await c.call('link_join', { p_code: s.code })).error === 'bad_code');
await c.call('link_leave');
await a.call('link_leave');
let f = await b.far();
check('やめると呼び出しが消えて、お知らせに残る', f.calls.length === 0 && f.missed[0]?.from === a.id, f);
check('やめた呼び出しには出られない', (await b.call('remote_answer', { p_call: call.id, p_ok: true })).error === 'call_ended');

await a.call('remote_call', { p_to: b.id });
await b.call('remote_answer', { p_call: (await b.far()).calls[0].id, p_ok: false });
f = await b.far();
check('「今は出られない」が、呼んだ人に分かる', (await a.beat()).call.status === 'declined' && f.calls.length === 0 && f.missed.length === 1, f);

// ---------- 出て、撮る ----------
s = await a.call('remote_call', { p_to: b.id });
// 相手も同時に呼んだら、その呼び出しに出たことになる
const got = await b.call('remote_call', { p_to: a.id });
check('同時に呼び合うと、そのままつながる', got.id === s.id && got.people?.length === 2 && got.call.status === 'answered' && got.call.here, got);
check('カメラの準備ができるまで撮れない', (await a.call('link_shoot')).error === 'not_ready');
check('部外者は写真を置けない', !!(await c.c.storage.from('photos').upload(`link/${s.id}/${c.id}/x.jpg`, JPG, { contentType: 'image/jpeg' })).error);
// 映像と声の「つなぎ方の合図」は、同じ遠隔リンクにいる相手にだけ届く
const heard = { b: [], c: [] };
for (const [k, x] of [['b', b], ['c', c]]) {
  await x.c.realtime.setAuth();
  await new Promise((ok) => { x.c.channel(`u:${x.id}`, { config: { private: true } }).on('broadcast', { event: 'rtc' }, (m) => heard[k].push(m.payload)).subscribe((st) => { if (st === 'SUBSCRIBED') ok(); }); });
}
const sig = { k: 'k1', type: 'offer', sdp: 'v=0' };
check('合図を相手に送れる', !(await a.call('link_signal', { p_to: b.id, p_data: sig }))?.error);
check('部外者には送れない', (await a.call('link_signal', { p_to: c.id, p_data: sig })).error === 'not_linked');
check('部外者からは送れない', (await c.call('link_signal', { p_to: a.id, p_data: sig })).error === 'not_linked');
check('大きすぎる合図は送れない', (await a.call('link_signal', { p_to: b.id, p_data: { ...sig, sdp: randomBytes(20000).toString('hex') } })).error === 'bad_signal');
await new Promise((ok) => { setTimeout(ok, 1500); });
check('合図は相手だけに、送った人の本当の id つきで届く', heard.b.length === 1 && heard.b[0].from === a.id && heard.b[0].session === got.id && heard.b[0].data.sdp === 'v=0' && !heard.c.length, heard);
s = await shoot(got, a, b, true);
check('投稿できる', !!s.postId, s);
await Promise.all([a, b].map((x) => x.call('link_leave')));

const sa = await a.st(), post = sa.posts.find((p) => p.id === s.postId);
check('遠隔の投稿だけに印が付く', JSON.stringify((await a.far()).posts) === JSON.stringify([s.postId]) && sa.posts.length === 2, (await a.far()).posts);
check('内カメの写真が裏に入る', post.people.every((p) => p.back), post);
check('チャットに残る', sa.messages.at(-1)?.text === '🔗 遠隔リンクして撮りました', sa.messages);
check('友達にも、遠隔の印が見える', (await c.far()).posts.includes(s.postId));
check('友達でない人には、投稿のidも見えない', (await d.far()).posts.length === 0);
check('同じ人とは1日1回まで', (await a.call('remote_call', { p_to: b.id })).error === 'remote_today' && (await b.far()).block[a.id] === 'today');
check('前の呼び出しのお知らせは残る', (await b.far()).missed.length === 1);
await a.call('block_person', { p_id: b.id });
f = await b.far();
check('ブロックすると、呼び出しのお知らせも消えて、呼べない', f.missed.length === 0 && (await b.call('remote_call', { p_to: a.id })).error === 'not_friends', f);
const anon = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });
check('ログインしないと合図は送れない', !!(await anon.rpc('link_signal', { p_to: a.id, p_data: sig })).error);
check('ログインしないと呼べない', !!(await anon.rpc('remote_state')).error && !!(await anon.rpc('remote_call', { p_to: a.id })).error);
await Promise.all([b, c].map((x) => x.c.removeAllChannels()));
console.log(bad ? `\n${bad}件 失敗` : '\n全部OK');
