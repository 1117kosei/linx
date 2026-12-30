import { useCallback, useEffect, useRef, useState } from 'react';
import { call } from './supabase';
import { LineState, listen, Mesh, Signal } from './rtc';

export type Side = 'back' | 'front';
export type FarLine = { state: LineState; stream: MediaStream | null };

const wait = (ms: number) => new Promise<void>((ok) => { setTimeout(ok, ms); });
const camera = (side: Side): MediaTrackConstraints => ({ facingMode: side === 'front' ? 'user' : { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } });

/**
 * 遠隔リンクのビデオ通話（Web版）。自分のカメラとマイクを1つずつ持ち、全員に送りながら、写真もそこから撮る。
 * スマホは2つのカメラを同時に使えないことが多いので、turn で切りかえる。声は切りかえている間も続く
 */
export function useFarCall({ on, me, session, peers, side }: { on: boolean; me: string; session?: string; peers: string[]; side: Side }) {
  const [mine, setMine] = useState<{ stream: MediaStream; side: Side } | null>(null);
  const [lines, setLines] = useState<Record<string, FarLine>>({});
  const [blocked, setBlocked] = useState(false);
  const [mic, setMicOn] = useState(true);
  const [voice, setVoice] = useState(false); // マイクが使えているか
  const video = useRef<MediaStreamTrack | null>(null);
  const audio = useRef<MediaStreamTrack | null>(null);
  const micOn = useRef(true);
  const now = useRef<Side | null>(null);
  const alive = useRef(false);
  const mesh = useRef<Mesh | null>(null);
  const line = useRef<Promise<void>>(Promise.resolve()); // 切りかえは1つずつ
  const eye = useRef<HTMLVideoElement | null>(null); // 写真を撮るための、画面に出さない映像

  const open = useCallback(async (to: Side) => {
    if (!alive.current || (now.current === to && video.current?.readyState === 'live')) return;
    // iPhoneは、前のカメラを止めてからでないと、もう1つがつかない
    video.current?.stop();
    now.current = null;
    const first = !audio.current;
    let s: MediaStream;
    try {
      // 最初だけマイクもいっしょに聞く（許可の画面が1回で済む）
      s = await navigator.mediaDevices.getUserMedia({ video: camera(to), audio: first ? { echoCancellation: true, noiseSuppression: true, autoGainControl: true } : false });
    } catch (e) {
      if (!first) throw e;
      s = await navigator.mediaDevices.getUserMedia({ video: camera(to) }); // マイクだけ使えない
    }
    if (!alive.current) { s.getTracks().forEach((t) => t.stop()); return; }
    if (s.getAudioTracks()[0]) { audio.current = s.getAudioTracks()[0]; audio.current.enabled = micOn.current; setVoice(true); }
    video.current = s.getVideoTracks()[0];
    now.current = to;
    mesh.current?.setTracks(video.current, audio.current);
    const stream = new MediaStream([video.current]);
    const v = eye.current ??= Object.assign(document.createElement('video'), { muted: true, playsInline: true });
    v.srcObject = stream;
    await Promise.race([v.play().catch(() => {}), wait(2500)]);
    setMine({ stream, side: to });
    setBlocked(false);
  }, []);
  const turn = useCallback((to: Side) => {
    const p = line.current.then(() => open(to));
    line.current = p.catch(() => {});
    return p;
  }, [open]);

  // つながりを作る・片づける
  useEffect(() => {
    if (!on || !session) return;
    alive.current = true;
    const m = mesh.current = new Mesh(me, (to, s: Signal) => call('link_signal', { p_to: to, p_data: s }).catch(() => {}),
      (id, state, stream) => setLines((o) => { const n = { ...o }; if (state) n[id] = { state, stream }; else delete n[id]; return n; }));
    m.setTracks(video.current, audio.current);
    const off = listen((h) => { if (h.session === session) m.receive(h.from, h.data); });
    // LINEなどから戻ったとき、止まっていたカメラをつけ直す
    const back = () => { if (document.visibilityState === 'visible') { if (now.current && video.current?.readyState === 'ended') turn(now.current).catch(() => {}); m.retry(); } };
    document.addEventListener('visibilitychange', back);
    return () => {
      alive.current = false;
      off();
      document.removeEventListener('visibilitychange', back);
      m.close();
      mesh.current = null;
      video.current?.stop();
      audio.current?.stop();
      video.current = audio.current = now.current = null;
      if (eye.current) eye.current.srcObject = null;
      setMine(null);
      setLines({});
    };
  }, [on, me, session, turn]);
  const start = useCallback(() => { turn(side).catch(() => setBlocked(true)); }, [turn, side]);
  useEffect(() => { if (on && session) start(); }, [on, session, start]);
  const ids = peers.join();
  useEffect(() => { mesh.current?.setPeers(ids ? ids.split(',') : []); }, [ids, on, session]);

  /** 今映っているところを写真にする。内カメは、鏡で見たとおりに残す（前からの決まり） */
  const snap = async () => {
    const v = eye.current;
    if (!v?.videoWidth || video.current?.readyState !== 'live') throw new Error('camera');
    const c = document.createElement('canvas');
    c.width = v.videoWidth; c.height = v.videoHeight;
    const g = c.getContext('2d')!;
    if (now.current === 'front') { g.translate(c.width, 0); g.scale(-1, 1); }
    g.drawImage(v, 0, 0);
    return c.toDataURL('image/jpeg', 0.92);
  };
  const setMic = (v: boolean) => { micOn.current = v; if (audio.current) audio.current.enabled = v; setMicOn(v); };
  const retry = useCallback(() => mesh.current?.retry(), []);
  return { mine, lines, blocked, voice, mic: mic && voice, setMic, start, turn, snap, retry };
}
