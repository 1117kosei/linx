import { Asset } from 'expo-asset';
import { SOUNDS, type Sound } from './sounds';

/**
 * 音を鳴らす（Web版）。iPhone の Safari は、指でさわった瞬間でないと <audio> を鳴らせない。
 * Web Audio なら、1回さわって起こしておけば、輪がはまった瞬間や 3・2・1 のような「あとから鳴る音」も遅れずに鳴る
 */
let ctx: AudioContext | null = null;
let last = { at: 0, clock: 0 }; // 前にさわったときの、本当の時刻と音の時計
let stuck = 0; // 「動いている」と言いながら音の時計が止まっていた回数（続けて）
const buffers: Partial<Record<Sound, AudioBuffer>> = {};
const LATE = 700; // 起きるのにこれより長くかかった音は、ずれて聞こえるので鳴らさない（ミリ秒）

/** 音は画面を開いたときに読みこんでおく（さわってから読むと、最初の1回が間に合わない）。AudioBuffer はどの AudioContext でも使える */
async function load() {
  const names = Object.keys(SOUNDS) as Sound[];
  const decoder = new OfflineAudioContext(1, 1, 44100);
  await Promise.all(names.map(async (n) => {
    try {
      const res = await fetch(Asset.fromModule(SOUNDS[n]).uri);
      if (res.ok) buffers[n] = await decoder.decodeAudioData(await res.arrayBuffer());
    } catch {
      // 読みこめなかった音は鳴らさない
    }
  }));
}

const frozen = (c: AudioContext, clock: number) => c.state === 'running' && c.currentTime === clock;

/**
 * 止まった AudioContext を起こし直す。iPhone では、別のアプリに行ったあとなどに「動いている」と言いながら
 * 止まっていることがあり、一度止めてから動かすと戻る。作り直すと、指をすべらせただけのときは鳴らす許可がもらえず、
 * 次に押すまでずっと鳴らなくなるので、まずは同じものを使い続ける
 */
function revive(c: AudioContext) {
  note(`止まっていたので起こす ${c.state}`);
  c.suspend().catch(() => {});
  c.resume().catch(() => {});
}

/** さわるたびに、鳴らせる状態か確かめる */
function wake(e: Event) {
  try {
    const now = performance.now();
    if (ctx && now - last.at > 500) stuck = frozen(ctx, last.clock) ? stuck + 1 : 0;
    // 起こし直しても戻らなかったら、押したとき（鳴らす許可が必ずもらえるとき）に作り直す
    if (ctx && (ctx.state === 'closed' || (stuck > 1 && e.type === 'click'))) {
      note('作り直す');
      ctx.close().catch(() => {});
      ctx = null;
      stuck = 0;
    }
    if (!ctx) {
      ctx = new AudioContext();
      // 音のない1粒を鳴らすと、iPhone でも確実に起きる
      const src = ctx.createBufferSource();
      src.buffer = ctx.createBuffer(1, 1, 44100);
      src.connect(ctx.destination);
      src.start();
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    else if (stuck && now - last.at > 500) revive(ctx);
    note(`${e.type} ${ctx.state} ${ctx.currentTime.toFixed(2)}`);
    last = { at: now, clock: ctx.currentTime };
  } catch {
    // 音が鳴らせないブラウザでは何もしない
  }
}
if (typeof document !== 'undefined') {
  load().catch(() => {}).then(() => note(`読みこんだ音 ${Object.keys(buffers).length}/${Object.keys(SOUNDS).length}`));
  for (const e of ['touchend', 'mousedown', 'click', 'keydown']) window.addEventListener(e, wake, { capture: true, passive: true });
}

/** アドレスの最後に #oto を付けて開くと、音の調子を画面に出す（スマホでだけ鳴らないときに調べるため） */
let board: HTMLElement | null = null;
function note(text: string) {
  if (typeof location === 'undefined' || location.hash !== '#oto') return;
  if (!board) {
    board = document.createElement('pre');
    board.style.cssText = 'position:fixed;left:0;right:0;bottom:0;margin:0;padding:8px;background:rgba(0,0,0,.8);color:#fff;font:12px/1.4 monospace;white-space:pre-wrap;pointer-events:none;z-index:99999';
    document.body.append(board);
  }
  board.textContent = [...(board.textContent ?? '').split('\n').slice(-11), `${(performance.now() / 1000).toFixed(1)} ${text}`].join('\n');
}

function start(c: AudioContext, name: Sound, buffer: AudioBuffer, wait: number) {
  const src = c.createBufferSource();
  src.buffer = buffer;
  src.connect(c.destination);
  const clock = c.currentTime;
  src.start(clock + Math.max(0, wait) / 1000, Math.max(0, -wait) / 1000);
  note(`鳴らす ${name} ${c.state} ${clock.toFixed(2)}`);
  // 時計が進んでいなければ、止まっているので起こし直す。それでも遅ければ、あとでまとめて鳴らないように取り消す
  setTimeout(() => { if (frozen(c, clock)) revive(c); }, 120);
  setTimeout(() => { if (c.currentTime === clock) { src.stop(); src.disconnect(); note(`鳴らなかった ${name}`); } }, LATE);
}

/** wait = 何ミリ秒あとに鳴らすか。マイナスなら、そのぶん音の頭を飛ばしてすぐ鳴らす */
export function play(name: Sound, wait = 0) {
  const c = ctx, buffer = buffers[name];
  if (!c || !buffer) { note(`鳴らせない ${name} ${c ? '読みこみ前' : 'さわる前'}`); return; }
  if (c.state === 'running') { start(c, name, buffer, wait); return; }
  // さわった直後でまだ起きている途中なら、起きてから、遅れたぶんを引いて鳴らす
  const asked = performance.now();
  note(`待つ ${name} ${c.state}`);
  c.resume().then(() => {
    const late = performance.now() - asked;
    if (late < LATE + Math.max(0, wait)) start(c, name, buffer, wait > 0 ? wait - late : wait);
    else note(`遅すぎた ${name} ${Math.round(late)}ms`);
  }).catch(() => {});
}
