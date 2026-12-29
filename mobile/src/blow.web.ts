import { useEffect, useRef } from 'react';
import { BLOW, type Blow } from './blowRule';

/** もうマイクを許しているか（許していれば、聞かずに始められる） */
export async function micGranted() {
  try { return (await navigator.permissions.query({ name: 'microphone' as PermissionName })).state === 'granted'; } catch { return false; }
}

/** on の間だけマイクで息の強さをはかる。音は、その場で大きさを見るだけで、録音も送信もしない */
export function useBlow(on: boolean, cb: Blow) {
  const live = useRef(cb);
  live.current = cb;
  useEffect(() => {
    if (!on) return;
    let off = false, stream: MediaStream | undefined, ctx: AudioContext | undefined, tick: ReturnType<typeof setInterval> | undefined;
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession, was = session?.type;
    const end = () => { if (!off && session && was) session.type = was; off = true; clearInterval(tick); stream?.getTracks().forEach((t) => t.stop()); ctx?.close().catch(() => {}); };
    (async () => {
      if (session) session.type = 'play-and-record'; // iPhone では、効果音用のままだとマイクが使えない
      // 声をはっきりさせる機能は、息の音を消してしまうので切る
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      if (off) { end(); return; }
      ctx = new AudioContext();
      await ctx.resume();
      if (off) { end(); return; }
      const ear = ctx.createAnalyser();
      ear.fftSize = 2048;
      ctx.createMediaStreamSource(stream).connect(ear);
      const wave = new Float32Array(ear.fftSize);
      const rule = BLOW((w) => live.current.onWind(w), () => { end(); live.current.onBlown(); });
      tick = setInterval(() => {
        ear.getFloatTimeDomainData(wave);
        rule(Math.sqrt(wave.reduce((s, v) => s + v * v, 0) / wave.length));
      }, 60);
    })().catch(() => { end(); live.current.onFail(); });
    return end;
  }, [on]);
}
