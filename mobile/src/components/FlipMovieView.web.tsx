import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { Post } from '../data';
import { dateOf } from '../data';
import { C } from '../theme';
import { HEIGHT, makeFlip, SECONDS, W } from '../flipVideo';

const TYPES = ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1.42E01F', 'video/mp4', 'video/webm'];

/** 裏返る動画をくり返し見せながら、最初の1回を録画する。できたら onFile、作れなければ onFail */
export function FlipMovieView({ post, names, onFile, onFail }: { post: Post; names: string; onFile: (f: File) => void; onFail: () => void }) {
  const el = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const first = useRef({ post, names }); // 途中で反応が届いて post が新しくなっても、作り直さない
  const live = useRef({ onFile, onFail });
  Object.assign(live.current, { onFile, onFail });
  useEffect(() => {
    let raf = 0, over = false, start = 0, made = false;
    let rec: MediaRecorder | null = null;
    const c = el.current?.getContext('2d');
    const type = typeof MediaRecorder === 'undefined' ? undefined : TYPES.find((t) => MediaRecorder.isTypeSupported(t));
    const record = () => {
      if (made || rec || !type || !el.current) return;
      const chunks: Blob[] = [];
      const r = new MediaRecorder(el.current.captureStream(30), { mimeType: type, videoBitsPerSecond: 8_000_000 });
      rec = r;
      r.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      r.onstop = () => {
        // 途中でほかの画面に行ったときは、rec が空になっている（戻ったら最初から撮り直す）
        if (over || rec !== r) return;
        rec = null;
        made = true;
        const mp4 = type.startsWith('video/mp4');
        live.current.onFile(new File(chunks, `linx.${mp4 ? 'mp4' : 'webm'}`, { type: mp4 ? 'video/mp4' : 'video/webm' }));
      };
      r.onerror = () => { if (!over) live.current.onFail(); };
      r.start();
    };
    const again = () => {
      if (document.hidden) { const r = rec; rec = null; if (r?.state === 'recording') r.stop(); } else start = 0;
    };
    const { post, names } = first.current;
    makeFlip(post, dateOf(post.dayOffset), names).then(({ draw }) => {
      if (over || !c) return;
      setReady(true);
      if (!type) live.current.onFail();
      const loop = (now: number) => {
        if (over) return;
        if (!start) { start = now; draw(c, 0); record(); }
        const t = (now - start) / 1000;
        if (t >= SECONDS) { if (rec?.state === 'recording') rec.stop(); start = now; }
        draw(c, t >= SECONDS ? 0 : t);
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    }).catch(() => { if (!over) live.current.onFail(); });
    document.addEventListener('visibilitychange', again);
    return () => { over = true; cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', again); if (rec?.state === 'recording') rec.stop(); };
  }, []);
  return (
    <View style={StyleSheet.absoluteFill}>
      <canvas ref={el} width={W} height={HEIGHT} style={{ width: '100%', height: '100%', display: 'block' }} aria-label="裏返る動画" />
      {!ready && <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}><Text style={{ color: C.muted }}>準備しています…</Text></View>}
    </View>
  );
}
