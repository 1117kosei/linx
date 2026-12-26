import { Asset } from 'expo-asset';
import { SOUNDS, type Sound } from './sounds';

/**
 * 音を鳴らす（Web版）。iPhone の Safari は、指でさわった瞬間でないと <audio> を鳴らせない。
 * Web Audio なら、1回さわって起こしておけば、輪がはまった瞬間や 3・2・1 のような「あとから鳴る音」も遅れずに鳴る
 */
let ctx: AudioContext | null = null;
let stale = false; // 別のアプリに行って戻ってきた。iPhone では「動いている」と言いながら鳴らないことがあるので、作り直す
let last = { at: 0, clock: 0 }; // 前にさわったときの、本当の時刻と音の時計
const buffers: Partial<Record<Sound, AudioBuffer>> = {};
const LATE = 400; // 起きるのにこれより長くかかった音は、ずれて聞こえるので鳴らさない（ミリ秒）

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

/** さわるたびに、鳴らせる状態か確かめる。止まっていたら起こし、起きないものは作り直す */
function wake() {
  try {
    const now = performance.now();
    const stuck = ctx?.state === 'running' && now - last.at > 500 && ctx.currentTime === last.clock;
    if (ctx && (stale || stuck)) {
      ctx.close().catch(() => {});
      ctx = null;
    }
    stale = false;
    if (!ctx) {
      ctx = new AudioContext();
      // 音のない1粒を鳴らすと、iPhone でも確実に起きる
      const src = ctx.createBufferSource();
      src.buffer = ctx.createBuffer(1, 1, 44100);
      src.connect(ctx.destination);
      src.start();
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    last = { at: now, clock: ctx.currentTime };
  } catch {
    // 音が鳴らせないブラウザでは何もしない
  }
}
if (typeof document !== 'undefined') {
  load().catch(() => {});
  for (const e of ['touchend', 'mousedown', 'click', 'keydown']) window.addEventListener(e, wake, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stale = true; });
}

function start(c: AudioContext, buffer: AudioBuffer, wait: number) {
  const src = c.createBufferSource();
  src.buffer = buffer;
  src.connect(c.destination);
  src.start(c.currentTime + Math.max(0, wait) / 1000, Math.max(0, -wait) / 1000);
}

/** wait = 何ミリ秒あとに鳴らすか。マイナスなら、そのぶん音の頭を飛ばしてすぐ鳴らす */
export function play(name: Sound, wait = 0) {
  const c = ctx, buffer = buffers[name];
  if (!c || !buffer) return;
  if (c.state === 'running') { start(c, buffer, wait); return; }
  // さわった直後でまだ起きている途中なら、起きてから、遅れたぶんを引いて鳴らす
  const asked = performance.now();
  c.resume().then(() => {
    const late = performance.now() - asked;
    if (late < LATE + Math.max(0, wait)) start(c, buffer, wait > 0 ? wait - late : wait);
  }).catch(() => {});
}
