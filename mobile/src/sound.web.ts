import { Asset } from 'expo-asset';
import { SOUNDS, type Sound } from './sounds';

/**
 * 音を鳴らす（Web版）。iPhone の Safari は、指でさわった瞬間でないと <audio> を鳴らせない。
 * Web Audio なら、1回さわって起こしておけば、輪がはまった瞬間や 3・2・1 のような「あとから鳴る音」も遅れずに鳴る
 */
let ctx: AudioContext | null = null;
const buffers: Partial<Record<Sound, AudioBuffer>> = {};

async function load(c: AudioContext, name: Sound) {
  try {
    const res = await fetch(Asset.fromModule(SOUNDS[name]).uri);
    if (res.ok) buffers[name] = await c.decodeAudioData(await res.arrayBuffer());
  } catch {
    // 読みこめなかった音は鳴らさない
  }
}

/** 最初にさわったときに用意する。電話や別のアプリで止められたあとも、次にさわったときに起こし直す */
function wake() {
  try {
    if (!ctx) {
      const c = new AudioContext();
      ctx = c;
      (Object.keys(SOUNDS) as Sound[]).forEach((n) => load(c, n));
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  } catch {
    // 音が鳴らせないブラウザでは何もしない
  }
}
if (typeof document !== 'undefined') {
  for (const e of ['pointerdown', 'touchend', 'click', 'keydown']) document.addEventListener(e, wake, { capture: true, passive: true });
}

/** wait = 何ミリ秒あとに鳴らすか。マイナスなら、そのぶん音の頭を飛ばしてすぐ鳴らす */
export function play(name: Sound, wait = 0) {
  const buffer = buffers[name];
  // 止まっている間にたのまれた音は、あとからまとめて鳴らないように捨てる
  if (!ctx || !buffer || ctx.state !== 'running') return;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.connect(ctx.destination);
  src.start(ctx.currentTime + Math.max(0, wait) / 1000, Math.max(0, -wait) / 1000);
}
