import React from 'react';
import { Circle, Path, Rect } from 'react-native-svg';
import type { Photo, Post } from './data';
import { GLOW, seams, srcOf } from './components/Neon';
import { BOTTOM, digitsOf, H, TOP } from './components/DayNumber';
import { rowsOf, togetherRatio, WORD } from './components/ui';
import { NEON } from './look';
import { pale, seasonOf, type Tube } from './seasons';
import { C } from './theme';

/**
 * インスタにのせる「裏返る動画」。ブラウザの部品を使うので、スマホアプリ版では components/FlipMovieDom.tsx の中で動く。表の白い紙が浮いて裏返り、ネオンがつくまでを canvas に描いて録画する。
 * 裏の顔は「いっしょに撮った友達だけ」のルールなので、自分の顔だけを出して、友達の顔は明かりの消えたネオンにする
 */
export const W = 1080, HEIGHT = 1920, SECONDS = 6.4;
const K = W / 390; // アプリの画面（横390）から動画への倍率
const FLIP = [1.5, 2.55], LIT = 2.75; // 裏返り始めと終わり、ネオンがつき始める時間（秒）
const FONT = '-apple-system, "Hiragino Sans", "Noto Sans JP", system-ui, sans-serif';
type Ctx = CanvasRenderingContext2D;
type Box = { x: number; y: number; w: number; h: number };

const canvas = (w: number, h: number, draw: (c: Ctx) => void) => {
  const el = document.createElement('canvas');
  el.width = Math.round(w);
  el.height = Math.round(h);
  draw(el.getContext('2d')!);
  return el;
};

/** 写真を読みこむ。よその場所の写真をそのまま描くと録画できなくなるので、いったん中身をもらってから使う */
async function load(photo: Photo): Promise<HTMLImageElement | null> {
  const src: unknown = srcOf(photo);
  const uri = typeof src === 'string' ? src : (src as { uri?: string } | undefined)?.uri;
  if (!uri) return null;
  const url = URL.createObjectURL(await (await fetch(uri)).blob());
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}
function cover(c: Ctx, img: HTMLImageElement, b: Box) {
  const k = Math.max(b.w / img.width, b.h / img.height), w = b.w / k, h = b.h / k;
  c.drawImage(img, (img.width - w) / 2, (img.height - h) / 2, w, h, b.x, b.y, b.w, b.h);
}

/** seasons.tsx の形（Rect・Circle・Path）を canvas に描く */
function paint(c: Ctx, node: React.ReactNode) {
  React.Children.forEach(node, (e) => {
    if (!React.isValidElement(e)) return;
    const p = e.props as { x?: number; y?: number; width?: number; height?: number; rx?: number; cx?: number; cy?: number; r?: number; d?: string; fill?: string; stroke?: string; strokeWidth?: number; children?: React.ReactNode };
    const path = new Path2D(e.type === Path ? p.d : undefined);
    if (e.type === Rect) path.roundRect(p.x ?? 0, p.y ?? 0, p.width ?? 0, p.height ?? 0, p.rx ?? 0);
    else if (e.type === Circle) path.arc(p.cx ?? 0, p.cy ?? 0, p.r ?? 0, 0, Math.PI * 2);
    else if (e.type !== Path) { paint(c, p.children); return; }
    if (p.fill !== 'none') { c.fillStyle = p.fill ?? '#000'; c.fill(path); }
    if (p.stroke) { c.strokeStyle = p.stroke; c.lineWidth = p.strokeWidth ?? 1; c.stroke(path); }
  });
}
function tubes(c: Ctx, of: Tube[]) {
  for (const t of of) {
    c.save();
    for (const [, name, args] of (t.t ?? '').matchAll(/(\w+)\(([^)]*)\)/g)) {
      const [a, b] = args.trim().split(/[ ,]+/).map(Number);
      if (name === 'translate') c.translate(a, b || 0);
      else if (name === 'rotate') c.rotate((a * Math.PI) / 180);
      else c.scale(a, b || a);
    }
    c.lineCap = c.lineJoin = 'round';
    const d = new Path2D(t.d), w = t.w ?? 3;
    c.strokeStyle = t.c;
    for (const [more, o] of [[13, 0.07], [9, 0.11], [5.5, 0.2], [2.2, 0.6]]) { c.globalAlpha = o; c.lineWidth = w + more; c.stroke(d); }
    c.globalAlpha = 1;
    c.strokeStyle = pale(t.c);
    c.lineWidth = w;
    c.stroke(d);
    c.restore();
  }
}
/** 光る線。shadow のぼかしを重ねる */
function shine(c: Ctx, color: string, draw: () => void) {
  c.save();
  c.shadowColor = color;
  for (const b of [90, 40, 16]) { c.shadowBlur = b; draw(); }
  c.restore();
}

/** 並べた写真の、1枚ずつの場所（ui.tsx の Together と同じ並び） */
function cells(n: number, b: Box): Box[] {
  if (n === 3) return [{ ...b, w: (b.w * 2) / 3 }, ...[0, 1].map((i) => ({ x: b.x + (b.w * 2) / 3, y: b.y + (b.h * i) / 2, w: b.w / 3, h: b.h / 2 }))];
  const rows = n === 4 ? [2, 2] : rowsOf(n);
  const all = rows.reduce((h, k) => h + 1 / k, 0);
  let y = b.y;
  return rows.flatMap((k) => {
    const h = b.h / k / all, at = y;
    y += h;
    return Array.from({ length: k }, (_, i) => ({ x: b.x + (b.w * i) / k, y: at, w: b.w / k, h }));
  });
}

export type FlipMovie = { draw: (c: Ctx, seconds: number) => void };

export async function makeFlip(post: Post, date: Date, names: string): Promise<FlipMovie> {
  const season = seasonOf(date);
  const parts = post.photo.kind === 'composite' ? post.photo.parts : [post.photo];
  const me = (post.cast ?? [post.from, ...post.with]).indexOf('me');
  const backs = post.back && (post.back.kind === 'composite' ? post.back.parts : [post.back]);
  const front = await Promise.all(parts.map(load));
  // だれも内カメで撮っていない日は、裏にも外カメの写真を並べる（アプリの裏と同じ）
  const back = backs ? await Promise.all(parts.map((_, i) => (i === me && backs[i] ? load(backs[i]) : null))) : front;

  // 上と下はインスタの文字やボタンが重なるので、大事なものは置かない
  const { left, right, ink, W: dw } = digitsOf(date.getDate());
  const num: Box = { x: 80, y: 310, w: 780, h: (780 / dw) * H };
  const k = num.w / dw;
  const line = num.y + num.h + 78;
  const top = line + (season.tops ? 92 : 50), ratio = togetherRatio(post.photo);
  const h = Math.min(1610 - top, 960 / ratio);
  const frame: Box = { x: (W - h * ratio) / 2, y: top, w: h * ratio, h };
  const grid = cells(parts.length, frame);
  const R = 34;
  const inNumber = (c: Ctx, draw: () => void) => { c.save(); c.translate(num.x, num.y + TOP * k); c.scale(k, k); draw(); c.restore(); };
  const rounded = (c: Ctx, b: Box, r: number) => { c.beginPath(); c.roundRect(b.x, b.y, b.w, b.h, r); };

  const words = (c: Ctx, color: string, muted: string) => {
    c.strokeStyle = c.fillStyle = color;
    c.save();
    c.translate(80, 236);
    c.scale(2.7, 2.7);
    c.lineWidth = 2.64;
    for (const x of [8.6, 18.9]) { c.beginPath(); c.arc(x, 0, 7.2, 0, Math.PI * 2); c.stroke(); }
    c.translate(33, 8.7);
    c.scale(0.021, 0.021);
    c.fill(new Path2D(WORD));
    c.restore();
    c.font = `800 42px ${FONT}`;
    c.fillText(`${date.getMonth() + 1}月 ${'日月火水木金土'[date.getDay()]}曜日`, 80, line);
    c.font = `800 60px ${FONT}`;
    c.fillText(post.title || 'きょうの投稿', 80, frame.y + frame.h + 104, 920);
    c.fillStyle = muted;
    c.font = `500 36px ${FONT}`;
    c.fillText(names, 80, frame.y + frame.h + 164, 920);
  };
  const fillNumber = (c: Ctx, img: HTMLImageElement | null, shade: string) => inNumber(c, () => {
    const d = new Path2D(left + right);
    if (!img) return false;
    c.clip(d);
    cover(c, img, { x: 0, y: -TOP, w: ink, h: TOP + BOTTOM });
    c.fillStyle = shade;
    c.fillRect(0, -TOP, ink, H);
  });

  // ---------- 表（白い紙） ----------
  const paper = canvas(W, HEIGHT, (c) => {
    c.fillStyle = C.bg;
    c.fillRect(0, 0, W, HEIGHT);
    inNumber(c, () => { c.fillStyle = C.ink; c.fill(new Path2D(left + right)); });
    fillNumber(c, front[me] ?? null, 'rgba(0,0,0,0.2)');
    c.save();
    rounded(c, frame, R);
    c.clip();
    grid.forEach((g, i) => { const p = front[i]; if (p) cover(c, p, { x: g.x + (g.x > frame.x + 1 ? 3 : 0), y: g.y + (g.y > frame.y + 1 ? 3 : 0), w: g.w, h: g.h }); });
    c.restore();
    words(c, C.ink, C.muted);
  });

  // ---------- 裏（ネオンの秘密基地）。壁と写真、左の光、右の光を別に描いておいて、明るさを変えて重ねる ----------
  const wall = canvas(W, HEIGHT, (c) => {
    const pattern = season.pattern('p') as React.ReactElement<{ width: number; height: number; children: React.ReactNode }>;
    const { width, height, children } = pattern.props;
    const tile = canvas(width * K, height * K, (t) => { t.scale(Math.round(width * K) / width, Math.round(height * K) / height); paint(t, children); });
    c.fillStyle = c.createPattern(tile, 'repeat')!;
    c.fillRect(0, 0, W, HEIGHT);
    fillNumber(c, back[me] ?? null, `${season.wall}4D`);
    c.save();
    rounded(c, frame, R);
    c.clip();
    grid.forEach((g, i) => {
      const p = back[i];
      if (p) { cover(c, p, g); return; }
      // まだ見られない友達の裏（ui.tsx の DarkFace と同じ絵）
      c.fillStyle = '#0C0A14';
      c.fillRect(g.x, g.y, g.w, g.h);
      const f = Math.min(g.w / 120, g.h / 160);
      c.save();
      c.translate(g.x + (g.w - 120 * f) / 2, g.y + (g.h - 160 * f) / 2);
      c.scale(f, f);
      c.lineCap = 'round';
      [['#1D1A2A', 8], ['#575169', 2.5]].forEach(([color, w]) => {
        c.strokeStyle = color as string;
        c.lineWidth = w as number;
        c.beginPath(); c.arc(60, 64, 24, 0, Math.PI * 2); c.stroke();
        c.stroke(new Path2D('M16 136C20 110 38 100 60 100C82 100 100 110 104 136'));
      });
      c.restore();
    });
    c.restore();
    words(c, NEON.ink, NEON.muted);
  });
  const glow = (c: Ctx, x: number, y: number, r: number, color: string, a: number) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `${color}${Math.round(a * 255).toString(16).padStart(2, '0')}`);
    g.addColorStop(1, `${color}00`);
    c.fillStyle = g;
    c.fillRect(0, 0, W, HEIGHT);
  };
  const digit = (c: Ctx, d: string, color: string) => inNumber(c, () => {
    const p = new Path2D(d);
    c.lineJoin = 'round';
    c.strokeStyle = color;
    for (const [w, a] of GLOW) { c.globalAlpha = a; c.lineWidth = w; c.stroke(p); }
    c.globalAlpha = 1;
    c.strokeStyle = '#FFF4FC';
    c.lineWidth = 10;
    c.stroke(p);
  });
  // 枠は左と右で色が違い、まん中でとけ合う
  const half = (c: Ctx, side: 0 | 1, color: string) => c.drawImage(canvas(W, HEIGHT, (h) => {
    h.strokeStyle = '#FFF4FC';
    h.lineWidth = 8;
    shine(h, color, () => { rounded(h, frame, R); h.stroke(); });
    const g = h.createLinearGradient(W * 0.3, 0, W * 0.7, 0);
    g.addColorStop(side, '#000');
    g.addColorStop(1 - side, '#0000');
    h.globalCompositeOperation = 'destination-in';
    h.fillStyle = g;
    h.fillRect(0, 0, W, HEIGHT);
  }), 0, 0);
  const topper = (c: Ctx, of: Tube[], x: number) => { c.save(); c.translate(x, frame.y - 6); c.scale(K * 0.92, K * 0.92); tubes(c, of); c.restore(); };
  const leftLight = canvas(W, HEIGHT, (c) => {
    glow(c, W * 0.18, HEIGHT * 0.2, W * 0.95, season.left, 0.36);
    glow(c, W * 0.5, HEIGHT * 0.78, W * 1.05, season.glow, 0.26);
    c.save();
    c.translate(0, 236 - 26 * K);
    c.scale(K, K);
    if (season.art) tubes(c, season.art);
    season.bulbs?.forEach(([x, y, color]) => {
      c.fillStyle = color;
      for (const [r, a] of [[9, 0.1], [6, 0.18], [3, 0.4]]) { c.globalAlpha = a; c.beginPath(); c.ellipse(x, y, 4 + r, 6 + r, 0, 0, Math.PI * 2); c.fill(); }
      c.globalAlpha = 1;
      c.fillStyle = pale(color, 0.45);
      c.beginPath(); c.ellipse(x, y, 4, 6, 0, 0, Math.PI * 2); c.fill();
    });
    c.restore();
    digit(c, left, season.left);
    half(c, 0, season.left);
    c.fillStyle = '#FFF4FC';
    shine(c, season.left, () => seams(parts.length).forEach((m) => (m.x === undefined
      ? c.fillRect(frame.x + m.from * frame.w, frame.y + (m.y ?? 0) * frame.h - 4, (m.to - m.from) * frame.w, 8)
      : c.fillRect(frame.x + m.x * frame.w - 4, frame.y + m.from * frame.h, 8, (m.to - m.from) * frame.h))));
    if (season.tops) topper(c, season.tops[0], frame.x + 66);
  });
  const rightLight = canvas(W, HEIGHT, (c) => {
    glow(c, W * 0.82, HEIGHT * 0.22, W * 0.95, season.right, 0.28);
    digit(c, right, season.right);
    half(c, 1, season.right);
    if (season.tops) topper(c, season.tops[1], frame.x + frame.w - 60);
  });
  const { fall } = season;
  const flakes = fall && [0, 1, 2, 3].map((i) => canvas(fall.size * K, fall.size * K, (c) => {
    const [x, y, w] = fall.box.split(' ').map(Number);
    c.scale((fall.size * K) / w, (fall.size * K) / w);
    c.translate(-x, -y);
    paint(c, fall.draw(i));
  }));

  // チカチカッとしてからつく（look.tsx と同じリズム）
  const flicker = (t: number, slow: number) => {
    let from = 0.13, at = 0;
    for (const [to, ms] of [[0.9, 180], [0.2, 90], [0.35, 380], [1, 90]]) {
      const d = (ms * slow) / 1000;
      if (t < at + d) return from + (to - from) * Math.max(0, (t - at) / d);
      from = to;
      at += d;
    }
    return 1;
  };
  const drawBack = (c: Ctx, t: number) => {
    const a = flicker(t - LIT, 1), b = flicker(t - LIT, 1.4);
    c.drawImage(wall, 0, 0);
    // 明かりがつくまでは、写真も暗い
    if (a < 1) { c.save(); c.globalAlpha = 0.75 * (1 - a); c.fillStyle = season.wall; rounded(c, frame, R); c.fill(); c.restore(); }
    c.globalAlpha = a;
    c.drawImage(leftLight, 0, 0);
    c.globalAlpha = b;
    c.drawImage(rightLight, 0, 0);
    c.globalAlpha = 1;
    if (flakes && fall && t > LIT) for (let i = 0; i < fall.n; i++) {
      const p = (i * 0.37 + (t - LIT) / (i % 2 ? 15 : 10)) % 1;
      const s = fall.size * K;
      c.save();
      c.globalAlpha = 0.9 * Math.min(1, (t - LIT) * 2);
      c.translate((((i * 61) % 97) / 100) * W + Math.sin(p * 6 + i) * 24, p * (HEIGHT + s * 2) - s);
      if (fall.spin) c.rotate(p * Math.PI * 4);
      c.drawImage(flakes[i % 4], -s / 2, -s / 2);
      c.restore();
    }
  };

  const page = canvas(W, HEIGHT, () => {}), pc = page.getContext('2d')!;
  const draw = (c: Ctx, t: number) => {
    if (t < FLIP[0]) { c.drawImage(paper, 0, 0); return; }
    if (t >= FLIP[1]) { drawBack(c, t); return; }
    // 裏返る: 浮いて少し小さくなりながら横に回る。縦の細い帯に分けて、近いほうを大きく描く
    const q = (t - FLIP[0]) / (FLIP[1] - FLIP[0]);
    const turn = (q < 0.5 ? 2 * q * q : 1 - 2 * (1 - q) ** 2) * Math.PI;
    const up = Math.sin(turn), showBack = turn > Math.PI / 2;
    pc.globalCompositeOperation = 'source-over';
    if (showBack) drawBack(pc, t); else pc.drawImage(paper, 0, 0);
    pc.fillStyle = `rgba(0,0,0,${0.22 * up})`;
    pc.fillRect(0, 0, W, HEIGHT);
    pc.globalCompositeOperation = 'destination-in';
    pc.fillStyle = '#000';
    pc.beginPath();
    pc.roundRect(0, 0, W, HEIGHT, 26 * K * up);
    pc.fill();
    const mix = (x: number, y: number) => Math.round(x + (y - x) * q);
    c.fillStyle = `rgb(${mix(237, 26)},${mix(237, 22)},${mix(234, 38)})`;
    c.fillRect(0, 0, W, HEIGHT);
    const size = 1 - 0.2 * up, a = showBack ? turn - Math.PI : turn, far = 1300 * K;
    const spot = (x: number) => { const z = far / (far + x * size * Math.sin(a)); return { x: W / 2 + x * size * Math.cos(a) * z, z: z * size }; };
    const step = 12;
    const l = spot(-W / 2), r = spot(W / 2);
    c.save();
    c.filter = 'blur(40px)'; // 効かないスマホでは、ふちのはっきりした影になる
    c.fillStyle = `rgba(0,0,0,${0.3 * up})`;
    c.beginPath();
    c.moveTo(l.x, HEIGHT / 2 - (HEIGHT / 2) * l.z + 60); c.lineTo(r.x, HEIGHT / 2 - (HEIGHT / 2) * r.z + 60);
    c.lineTo(r.x, HEIGHT / 2 + (HEIGHT / 2) * r.z + 50); c.lineTo(l.x, HEIGHT / 2 + (HEIGHT / 2) * l.z + 50);
    c.fill();
    c.restore();
    for (let x = 0; x < W; x += step) {
      const p = spot(x - W / 2), n = spot(x + step - W / 2), th = HEIGHT * ((p.z + n.z) / 2);
      if (n.x > p.x) c.drawImage(page, x, 0, step, HEIGHT, p.x, (HEIGHT - th) / 2, n.x - p.x + 0.8, th);
    }
  };
  return { draw };
}
