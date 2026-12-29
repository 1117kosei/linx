import React, { useCallback, useEffect, useRef, useState } from 'react';
import { drawGlass } from '../glass';
import { type GlassMark, POP, swell, WAVE, waveAt } from '../glassField';
import { localUri } from '../localPhoto';
import type { Sheet } from '../photoSheets';
import { type MarksProps, PlainMarks, useLanded } from './PlainMarks';

export { type Mark, sticking } from './PlainMarks';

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

/** すぐ前に置いた写真（Together）と同じ並びの絵を作る。under=ガラスの中に見える、写真どうしの間の白い線がないもの、face=見えているままのもの（波紋のときだけ作る） */
async function copyPhotos(photo: Element, w: number, h: number, dpr: number) {
  const cells = [...photo.querySelectorAll('img')].map((el) => {
    // 裏返す途中の回転に左右されないように、画面の場所ではなく置き方から数える
    let x = 0, y = 0;
    for (let e: HTMLElement | null = el; e && e !== photo; e = e.offsetParent as HTMLElement | null) { x += e.offsetLeft; y += e.offsetTop; }
    return { x, y, w: el.offsetWidth, h: el.offsetHeight, src: el.currentSrc || el.src };
  });
  if (!cells.length) return null;
  const ims = await Promise.all(cells.map((c) => load(c.src)));
  const paper = getComputedStyle(photo).backgroundColor;
  const make = (line: boolean) => {
    const cv = document.createElement('canvas');
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    const c = cv.getContext('2d')!;
    c.scale(dpr, dpr);
    if (line) { c.fillStyle = paper; c.fillRect(0, 0, w, h); }
    cells.forEach((b, i) => {
      const im = ims[i], k = Math.max(b.w / im.width, b.h / im.height), sw = b.w / k, sh = b.h / k;
      const l = !line && b.x > 1 ? 1 : 0, t = !line && b.y > 1 ? 1 : 0; // すき間（2）を両側から1ずつうめる
      const r = !line && b.x + b.w < w - 1 ? 1 : 0, d = !line && b.y + b.h < h - 1 ? 1 : 0;
      c.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, b.x - l, b.y - t, b.w + l + r, b.h + t + d);
    });
    return cv;
  };
  let face: HTMLCanvasElement | null = null;
  return { under: make(false), face: () => (face ??= make(true)) };
}

/** ちらした写真（アルバム）は、かたむきと重なりがあるので、置き方を受け取って描く */
async function copyPile(sheets: Sheet[], w: number, h: number, dpr: number) {
  const ims = await Promise.all(sheets.map((s) => Promise.all(s.cells.map((c) => (c.src ? localUri(c.src).then(load) : null)))));
  const make = (line: boolean) => {
    const cv = document.createElement('canvas');
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    const c = cv.getContext('2d')!;
    sheets.forEach((s, k) => {
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.translate(s.x, s.y); c.rotate(s.rot); c.scale(s.k, s.k); c.translate(-s.w / 2, -s.h / 2);
      c.fillStyle = s.bg; c.fillRect(0, 0, s.w, s.h);
      s.cells.forEach((b, i) => {
        const im = ims[k][i], [l, t, r, d] = line ? [0, 0, 0, 0] : b.gap;
        if (!im) return;
        const z = Math.max(b.w / im.width, b.h / im.height), sw = b.w / z, sh = b.h / z;
        c.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, b.x - l, b.y - t, b.w + l + r, b.h + t + d);
      });
    });
    return cv;
  };
  let face: HTMLCanvasElement | null = null;
  return { under: make(false), face: () => (face ??= make(true)) };
}
type Photos = NonNullable<Awaited<ReturnType<typeof copyPhotos>>>;

/** 写真の上の誕生日の数字（ガラス）。描けないブラウザでは、透ける白い数字にする */
export function BirthMarks(props: MarksProps) {
  const { marks, w, h, still, sheets } = props;
  const ref = useRef<HTMLCanvasElement>(null);
  const [plain, setPlain] = useState(false);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const live = useRef({ marks, still, photos: null as Photos | null, wave: null as { x: number; y: number; t0: number } | null, born: new Map<string, number>(), raf: 0 });
  live.current.marks = marks;
  live.current.still = still;

  const paint = useCallback(() => {
    const s = live.current;
    cancelAnimationFrame(s.raf);
    const frame = () => {
      const out = ref.current;
      if (!out || !s.photos) return;
      const now = performance.now() / 1000;
      let more = false;
      const list = s.marks.map((m): GlassMark => {
        const t = now - (s.born.get(m.key) ?? 0);
        if (t < POP) more = true;
        return { ...m, scale: t < POP ? swell(t) : 1 };
      });
      const t = s.wave ? now - s.wave.t0 : 0;
      if (t > WAVE) s.wave = null;
      const wave = s.wave && waveAt(s.wave.x, s.wave.y, Math.max(0, t));
      if (wave) more = true;
      if (!drawGlass(out, s.photos.under, list, dpr, wave, wave && s.photos.face())) { setPlain(true); return; }
      if (more) s.raf = requestAnimationFrame(frame);
    };
    s.raf = requestAnimationFrame(frame);
  }, [dpr]);

  // 下の写真が出そろうたびに、写しを作り直す
  useEffect(() => {
    const photo = ref.current?.previousElementSibling;
    if (plain || !photo) return;
    let on = true;
    const pile = sheets.length > 1;
    const copy = () => (pile ? copyPile(sheets, w, h, dpr) : copyPhotos(photo, w, h, dpr)).then((cv) => {
      if (!on || !cv) return;
      const s = live.current;
      // 写真を待っている間に貼られた分は、ここから動かしはじめる
      if (!s.photos) { const now = performance.now() / 1000; s.born.forEach((_, k) => s.born.set(k, now)); if (s.wave) s.wave.t0 = now; }
      s.photos = cv;
      paint();
    }).catch(() => { if (on) setPlain(true); });
    copy();
    if (pile) return () => { on = false; };
    const watch = new MutationObserver(copy);
    watch.observe(photo, { childList: true, subtree: true });
    return () => { on = false; watch.disconnect(); };
  }, [w, h, dpr, plain, paint, sheets]);

  // 新しくついた数字と、押して動いた数字はふくらませる。貼った所からは波紋を広げる
  useLanded(marks, still, useCallback((moved, at) => {
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const s = live.current, now = performance.now() / 1000;
      moved.forEach((m) => s.born.set(m.key, now));
      if (at) s.wave = { x: at.x, y: at.y, t0: now };
    }
    paint();
  }, [paint]));
  useEffect(() => { const s = live.current; return () => cancelAnimationFrame(s.raf); }, []);

  if (plain) return <PlainMarks {...props} />;
  return <canvas ref={ref} width={Math.round(w * dpr)} height={Math.round(h * dpr)} aria-hidden style={{ position: 'absolute', left: 0, top: 0, width: w, height: h, pointerEvents: 'none' }} />;
}
