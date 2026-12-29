import React, { useCallback, useEffect, useRef, useState } from 'react';
import { drawGlass, type GlassMark } from '../glass';
import { type Mark, type MarksProps, PlainMarks } from './PlainMarks';

export type { Mark } from './PlainMarks';

/** 出てきた数字がふくらんで、少しゆれて止まるまで（秒） */
const POP = 1.1;
const swell = (t: number) => Math.max(0, 1 - Math.exp(-6.5 * t) * Math.cos(17 * t));
const loaded = new Map<string, Promise<HTMLImageElement>>();
const load = (src: string) => {
  let p = loaded.get(src);
  if (!p) {
    p = new Promise((ok, no) => {
      const im = new window.Image();
      im.crossOrigin = 'anonymous'; // 写真は別の場所（Supabase）にあるので、これがないと絵として使えない
      im.onload = () => ok(im);
      im.onerror = () => { loaded.delete(src); no(new Error('photo')); };
      im.src = src;
    });
    loaded.set(src, p);
    if (loaded.size > 60) loaded.delete(loaded.keys().next().value!);
  }
  return p;
};

/** すぐ前に置いた写真（Together）と同じ並びの絵を作る。写真どうしの間の白い線は、ガラスの中では見せない */
async function copyPhotos(photo: Element, w: number, h: number, dpr: number) {
  const cells = [...photo.querySelectorAll('img')].map((el) => {
    // 裏返す途中の回転に左右されないように、画面の場所ではなく置き方から数える
    let x = 0, y = 0;
    for (let e: HTMLElement | null = el; e && e !== photo; e = e.offsetParent as HTMLElement | null) { x += e.offsetLeft; y += e.offsetTop; }
    return { x, y, w: el.offsetWidth, h: el.offsetHeight, src: el.currentSrc || el.src };
  });
  if (!cells.length) return null;
  const ims = await Promise.all(cells.map((c) => load(c.src)));
  const cv = document.createElement('canvas');
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  const c = cv.getContext('2d')!;
  c.scale(dpr, dpr);
  cells.forEach((b, i) => {
    const im = ims[i], k = Math.max(b.w / im.width, b.h / im.height), sw = b.w / k, sh = b.h / k;
    const l = b.x > 1 ? 1 : 0, t = b.y > 1 ? 1 : 0; // すき間（2）を両側から1ずつうめる
    const r = b.x + b.w < w - 1 ? 1 : 0, d = b.y + b.h < h - 1 ? 1 : 0;
    c.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, b.x - l, b.y - t, b.w + l + r, b.h + t + d);
  });
  return cv;
}

/** 写真の上の誕生日の数字（ガラス）。描けないブラウザでは、透ける白い数字にする */
export function BirthMarks(props: MarksProps) {
  const { marks, w, h, still } = props;
  const ref = useRef<HTMLCanvasElement>(null);
  const [plain, setPlain] = useState(false);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const live = useRef({ marks, still, under: null as HTMLCanvasElement | null, born: new Map<string, number>(), raf: 0 });
  live.current.marks = marks;
  live.current.still = still;

  const paint = useCallback(() => {
    const s = live.current;
    cancelAnimationFrame(s.raf);
    const frame = () => {
      const out = ref.current;
      if (!out || !s.under) return;
      const now = performance.now() / 1000;
      let more = false;
      const list = s.marks.map((m): GlassMark => {
        const t = now - (s.born.get(m.key) ?? 0);
        if (t < POP) more = true;
        return { ...m, scale: t < POP ? swell(t) : 1 };
      });
      if (!drawGlass(out, s.under, list, dpr)) { setPlain(true); return; }
      if (more) s.raf = requestAnimationFrame(frame);
    };
    s.raf = requestAnimationFrame(frame);
  }, [dpr]);

  // 下の写真が出そろうたびに、写しを作り直す
  useEffect(() => {
    const photo = ref.current?.previousElementSibling;
    if (plain || !photo) return;
    let on = true;
    const copy = () => copyPhotos(photo, w, h, dpr).then((cv) => { if (on && cv) { live.current.under = cv; paint(); } }).catch(() => { if (on) setPlain(true); });
    copy();
    const watch = new MutationObserver(copy);
    watch.observe(photo, { childList: true, subtree: true });
    return () => { on = false; watch.disconnect(); };
  }, [w, h, dpr, plain, paint]);

  // 新しくついた数字と、押して動いた数字はふくらませる。指で動かした分はそのまま
  const was = useRef<{ marks: Map<string, Mark>; still: boolean } | null>(null);
  useEffect(() => {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const old = was.current, now = performance.now() / 1000;
    if (!calm && !still && !old?.still) marks.forEach((m) => {
      const b = old?.marks.get(m.key);
      const moved = !!b && b.w === m.w && Math.hypot(b.x - m.x, b.y - m.y) > 1;
      const fresh = !known.has(m.key) && Date.now() - opened > 3000;
      if (moved || fresh) live.current.born.set(m.key, now);
    });
    marks.forEach((m) => known.add(m.key));
    was.current = { marks: new Map(marks.map((m) => [m.key, m])), still };
    paint();
  }, [marks, still, paint]);
  useEffect(() => { const s = live.current; return () => cancelAnimationFrame(s.raf); }, []);

  if (plain) return <PlainMarks {...props} />;
  return <canvas ref={ref} width={Math.round(w * dpr)} height={Math.round(h * dpr)} aria-hidden style={{ position: 'absolute', left: 0, top: 0, width: w, height: h, pointerEvents: 'none' }} />;
}
/** もう1回見せた数字と、アプリを開いてすぐの（前からある）数字は、動かさずに出す */
const known = new Set<string>();
const opened = Date.now();
