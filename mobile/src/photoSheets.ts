import type { Photo } from './data';
import { C } from './theme';
import { srcOf } from './components/Neon';
import { rowsOf, togetherRatio } from './components/ui';

/** 写真1枚の場所。gap=左・上・右・下に、となりの写真とのすき間（2）があれば1 */
export type Cell = { src?: ReturnType<typeof srcOf>; x: number; y: number; w: number; h: number; gap: [number, number, number, number] };
/** 写真をのせた紙1枚。x, y=まん中の場所、rot=かたむき（ラジアン）、k=大きさ */
export type Sheet = { x: number; y: number; w: number; h: number; rot: number; k: number; bg: string; cells: Cell[] };

/** Together（ui.tsx）を幅 w で置いたときの、写真1枚ずつの場所。左上は x0, y0 */
export function cellsOf(photo: Photo, w: number, x0 = 0, y0 = 0): Cell[] {
  const parts = photo.kind === 'composite' ? photo.parts : [photo], n = parts.length, h = w / togetherRatio(photo);
  const cell = (i: number, x: number, y: number, cw: number, ch: number): Cell => ({ src: srcOf(parts[i]), x: x0 + x, y: y0 + y, w: cw, h: ch, gap: [+(x > 1), +(y > 1), +(x + cw < w - 1), +(y + ch < h - 1)] });
  if (n === 3) {
    const big = ((w - 2) * 2) / 3, small = (w - 2) / 3, half = (h - 2) / 2;
    return [cell(0, 0, 0, big, h), cell(1, big + 2, 0, small, half), cell(2, big + 2, half + 2, small, half)];
  }
  const rows = n === 4 ? [2, 2] : rowsOf(n), all = rows.reduce((s, k) => s + 1 / k, 0), out: Cell[] = [];
  let y = 0;
  for (const k of rows) {
    const cw = (w - 2 * (k - 1)) / k, ch = ((h - 2 * (rows.length - 1)) / k) / all;
    for (let j = 0; j < k; j++) out.push(cell(out.length, j * (cw + 2), y, cw, ch));
    y += ch + 2;
  }
  return out;
}

export function togetherSheet(photo: Photo, w: number): Sheet {
  const h = w / togetherRatio(photo);
  return { x: w / 2, y: h / 2, w, h, rot: 0, k: 1, bg: C.bg, cells: cellsOf(photo, w) };
}
