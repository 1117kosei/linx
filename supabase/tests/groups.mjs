// グループチャットとグループの遠隔リンクの決まりを、本物の通信で確かめる。使い方は security.mjs と同じ（テスト用サーバーで動かす）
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
  return { c, call, name, id: data.user.id, st: () => call('linx_state'), g: () => call('group_state'), far: () => call('remote_state'), beat: () => call('remote_beat') };
}
// a は b・c・d・e の友達。b と c は友達でない。x はだれの友達でもない
const [a, b, c, d, e, x] = await Promise.all(['ga', 'gb', 'gc', 'gd', 'ge', 'gx'].map(person));
const invite = (await a.st()).me.invite;
for (const p of [b, c, d, e]) {
  await p.call('accept_invite', { p_invite: invite });
  await a.call('answer_request', { p_from: p.id, p_ok: true });
}
const only = async (p) => (await p.g()).groups[0];

// ---------- 作る・話す ----------
check('友達が1人だけでは作れない', (await a.call('create_group', { p_name: '', p_ids: [b.id] })).error === 'too_few');
check('友達でない人は入れられない', (await a.call('create_group', { p_name: '', p_ids: [b.id, x.id] })).error === 'not_friends');
check('作れなかったグループは残らない', (await a.g()).groups.length === 0);
const g = await a.call('create_group', { p_name: '', p_ids: [b.id, c.id] });
let sb = await b.g();
check('入れられた人にグループが届く', sb.groups.length === 1 && sb.groups[0].id === g && sb.groups[0].members.length === 2 && !sb.groups[0].members.includes(b.id), sb.groups);
check('友達でないメンバーは名前だけ（誕生日は出ない）', sb.people.length === 1 && sb.people[0].id === c.id && !('month' in sb.people[0]) && !('bio' in sb.people[0]), sb.people);
check('グループを作ったお知らせが全員に見える', sb.messages.length === 1 && sb.messages[0].from === null, sb.messages);
await b.call('send_group_message', { p_group: g, p_text: 'グループのひみつ' });
check('全員に届く', (await c.g()).messages.at(-1).text === 'グループのひみつ' && (await a.g()).messages.at(-1).from === b.id);
check('メンバーでない人には、何も見えない', (await d.g()).groups.length === 0 && !JSON.stringify([await d.g(), await x.g(), await d.st()]).includes('ひみつ'));
for (const [fn, args] of [['send_group_message', { p_text: 'x' }], ['rename_group', { p_name: 'x' }], ['add_group_members', { p_ids: [a.id] }], ['leave_group', {}], ['group_call', { p_ids: [a.id, b.id] }]]) {
  check(`メンバーでない人は ${fn} できない`, (await d.call(fn, { p_group: g, ...args })).error === 'not_found');
}
check('ひどい言葉は送れない', (await b.call('send_group_message', { p_group: g, p_text: '死ね' })).error === 'bad_words' && (await b.call('rename_group', { p_group: g, p_name: '死ね' })).error === 'bad_words');

// ---------- 足す・名前・抜ける ----------
check('自分の友達でない人は足せない', (await b.call('add_group_members', { p_group: g, p_ids: [d.id] })).error === 'not_friends');
await a.call('add_group_members', { p_group: g, p_ids: [d.id, d.id, b.id] });
const sd = await d.g();
check('足した人にも届き、入る前の話は見えない', sd.groups.length === 1 && sd.messages.length === 1 && sd.messages[0].text === 'gdが入りました', sd.messages);
await b.call('rename_group', { p_group: g, p_name: ' フィルム部 ' });
check('名前は全員で変わる', (await only(c)).name === 'フィルム部');
await a.call('add_group_members', { p_group: g, p_ids: [e.id] });
await e.call('leave_group', { p_group: g });
check('抜けると、抜けた人には見えなくなる', (await e.g()).groups.length === 0 && (await e.g()).messages.length === 0 && (await only(a)).members.length === 3);
await a.call('add_group_members', { p_group: g, p_ids: [e.id] });
const crowd = await Promise.all(['h1', 'h2', 'h3', 'h4'].map(person));
for (const p of crowd) { await p.call('accept_invite', { p_invite: invite }); await a.call('answer_request', { p_from: p.id, p_ok: true }); }
check('8人をこえては足せない', (await a.call('add_group_members', { p_group: g, p_ids: crowd.map((p) => p.id) })).error === 'group_full' && (await only(a)).members.length === 4);
await b.call('block_person', { p_id: e.id });
check('ブロックした人とは、同じ新しいグループに入れない', (await a.call('create_group', { p_name: '', p_ids: [b.id, e.id] })).error === 'group_blocked');
await e.call('send_group_message', { p_group: g, p_text: 'bには見えない' });
check('あとからブロックした人の発言は見えない', !JSON.stringify(await b.g()).includes('bには見えない') && (await a.g()).messages.at(-1).text === 'bには見えない');

// ---------- 会ってリンクしておく（a と b・c・d） ----------
const upload = async (s, p, take) => {
  const path = `link/${s}/${p.id}/${take}.jpg`;
  await p.c.storage.from('photos').upload(path, JPG, { contentType: 'image/jpeg' });
  return p.call('link_photo', { p_take: take, p_path: path });
};
const ready = (...ps) => Promise.all(ps.map((p) => p.call('link_ready', { p_ids: ps.map((q) => q.id) })));
check('会ってリンクした人が2人いないと呼べない', (await a.call('group_call', { p_group: g, p_ids: [b.id, c.id] })).error === 'remote_few');
for (const p of [b, c, d]) {
  const l = await a.call('link_start');
  await p.call('link_join', { p_code: l.code });
  await ready(a, p);
  const { take } = await a.call('link_shoot');
  await upload(l.id, a, take); await upload(l.id, p, take);
  await a.call('link_post', { p_title: '' });
  await Promise.all([a, p].map((q) => q.call('link_leave')));
}

// ---------- 呼ぶ・出る ----------
check('呼ぶ人が会っていない人は呼べない', (await b.call('group_call', { p_group: g, p_ids: [a.id, c.id] })).error === 'remote_few');
let s = await a.call('group_call', { p_group: g, p_ids: [b.id, c.id, d.id, e.id, x.id] });
check('会ったことがある人だけを呼ぶ', s.call.group === g && s.call.status === 'calling' && s.call.ringing.length === 3 && !s.call.ringing.includes(e.id) && s.people.length === 1, s.call);
const callOf = async (p) => (await p.g()).calls[0];
check('呼ばれた人にだけ届き、1対1の呼び出しには出ない', (await callOf(b)).from === a.id && !(await callOf(e)) && (await b.far()).calls.length === 0, await b.g());
check('ほかの人の呼び出しには出られない', (await e.call('group_answer', { p_call: (await callOf(b)).id, p_ok: true })).error === 'call_ended' && (await b.call('remote_answer', { p_call: (await callOf(b)).id, p_ok: true })).error === 'call_ended');
check('呼ばれていないメンバーは、別の集まりを始められない', (await e.call('group_call', { p_group: g, p_ids: [a.id, b.id] })).error === 'group_busy');
s = await b.call('group_answer', { p_call: (await callOf(b)).id, p_ok: true });
check('出ると集まりに入る', s.people.length === 2 && s.call.status === 'calling' && s.call.here && s.call.ringing.length === 2, s);
await c.call('group_answer', { p_call: (await callOf(c)).id, p_ok: false });
check('ことわった人は、呼び出し中から消える', (await a.beat()).call.ringing.join() === d.id && !(await callOf(c)));
check('ことわっても、撮る前なら入り直せる', (await only(c)).open === true && (await c.call('group_call', { p_group: g, p_ids: [] })).people.length === 3);
check('友達でなくても、いっしょに入れる', (await b.beat()).people.map((p) => p.id).includes(c.id));
await ready(a, b, c);
await c.call('link_leave');
check('抜けると、準備はやり直しになる', (await a.call('link_shoot')).error === 'not_ready');
await c.call('group_call', { p_group: g, p_ids: [] });
await ready(a, b, c);
const shot = await b.call('link_shoot');
check('全員の準備ができると撮れる', shot.take === 1, shot);
check('撮りはじめたら、あとから出られない', !(await callOf(d)) && (await d.call('group_call', { p_group: g, p_ids: [a.id] })).error === 'group_busy' && (await d.g()).missed.length === 1, await d.g());
for (const p of [a, b, c]) await upload(shot.id, p, 1);
s = await b.call('link_post', { p_title: 'テスト' });
check('投稿できる', !!s.postId, s);
await Promise.all([a, b, c].map((p) => p.call('link_leave')));

// ---------- 撮ったあと ----------
const has = async (p) => (await p.st()).posts.some((q) => q.id === s.postId);
check('写っている人と、その友達に見える', (await has(a)) && (await has(c)) && (await has(d)) && !(await has(x)));
check('遠隔の印が付く', (await a.far()).posts.includes(s.postId));
check('遠隔で撮っただけでは友達にならない', !(await b.st()).friends.some((f) => f.id === c.id));
check('グループのチャットに残る', (await d.g()).messages.at(-1).text === '🔗 3人で遠隔リンクして撮りました', (await d.g()).messages.at(-1));
check('グループで1日1回まで', (await only(d)).today === true && (await a.call('group_call', { p_group: g, p_ids: [b.id, c.id] })).error === 'remote_group_today');
check('1対1の回数には数えない。会ったことにもならない', (await a.far()).block[b.id] === null && (await a.call('create_group', { p_name: '2つめ', p_ids: [b.id, c.id] })).length === 36);

// ---------- 呼んだ人が抜ける・抜けたあと ----------
const g2 = (await a.g()).groups.find((q) => q.name === '2つめ').id;
await a.call('group_call', { p_group: g2, p_ids: [b.id, c.id] });
await b.call('group_answer', { p_call: (await callOf(b)).id, p_ok: true });
await a.call('link_leave');
s = await b.beat();
check('呼んだ人がやめたら、まだ出ていない人の呼び出しは消えて、お知らせに残る', !(await callOf(c)) && (await c.g()).missed.length === 1 && s.people.length === 1 && s.call.status === 'answered' && !s.call.ringing.length, s);
await b.call('leave_group', { p_group: g2 });
check('グループを抜けると、遠隔リンクからも抜ける', (await b.beat()) === null && !(await b.g()).groups.some((q) => q.id === g2));
await a.call('remote_call', { p_to: b.id });
check('1対1の遠隔リンクは、今までどおり', (await b.far()).calls[0]?.from === a.id && (await b.g()).calls.length === 0 && (await a.beat()).call.other === b.id);
await a.call('link_leave');

// ---------- 直接さわれない ----------
const anon = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });
check('ログインしないと何も呼べない', !!(await anon.rpc('group_state')).error && !!(await anon.rpc('send_group_message', { p_group: g, p_text: 'x' })).error);
for (const t of ['groups', 'group_members', 'group_messages']) check(`表 ${t} は直接読めない`, !!(await c.c.schema('app').from(t).select('*')).error);
check('アカウントを消すと、グループからもいなくなる', !((await c.call('close_account'))?.error) && (await a.c.storage.from('photos').list('x')) && await (async () => {
  const t = await c.call('photo_trash'); if (t.length) await c.c.storage.from('photos').remove(t);
  const r = await c.call('delete_account'); return !r?.error && !(await only(d)).members.includes(c.id);
})());
console.log(bad ? `\n${bad}件 失敗` : '\n全部OK');
process.exit(bad ? 1 : 0);
