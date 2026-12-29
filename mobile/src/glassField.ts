/** ガラスの数字の、Web版（glass.ts）とスマホアプリ版（glassSkia.ts）で同じ部分: 動きと、数字の形の計算 */
/** 貼った所から広がる波紋: まん中、広がった半径、ゆらす強さ */
export type Wave = { x: number; y: number; r: number; power: number };
/** 波紋の見えている長さ（秒）と、t 秒後の形 */
export const WAVE = 1.5;
export const waveAt = (x: number, y: number, t: number): Wave => ({ x, y, r: 12 + 300 * t * (1 - t * 0.18), power: 9 * Math.min(1, t * 9) * Math.max(0, 1 - t / WAVE) ** 1.6 });

export type GlassMark = { month: number; day: number; x: number; y: number; size: number; rot: number; scale: number };
/** 出てきた数字がふくらんで、少しゆれて止まるまで（秒） */
export const POP = 1.1;
export const swell = (t: number) => Math.max(0, 1 - Math.exp(-6.5 * t) * Math.cos(17 * t));

export const PAD = 0.3; // 影のための余白（数字の高さを1とする）
export const CELL = 200; // 数字の形を持っておく細かさ（高さのピクセル）
export const RANGE = 0.3; // ふちからの距離をどこまで持つか
export const FINE = 2; // 距離を計算するときは、この倍の細かさの絵を使う

// 1本の列の距離変換（Felzenszwalb）
function edt(f: Float64Array, w: number, h: number) {
  const run = (n: number, at: number, step: number) => { const v = new Int32Array(n), z = new Float64Array(n + 1), g = new Float64Array(n); for (let i = 0; i < n; i++) g[i] = f[at + i * step];
    let k = 0; z[0] = -1e20; z[1] = 1e20;
    for (let q = 1; q < n; q++) { let s; do { const r = v[k]; s = (g[q] + q * q - g[r] - r * r) / (2 * q - 2 * r); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = 1e20; }
    for (let q = 0, j = 0; q < n; q++) { while (z[j + 1] < q) j++; f[at + q * step] = (q - v[j]) ** 2 + g[v[j]]; } };
  for (let x = 0; x < w; x++) run(h, x, w);
  for (let y = 0; y < h; y++) run(w, y * w, 1);
}

/** 数字の形: R=ふちまでの距離（内側がプラス）、GB=外向きの向き。on(i)=w*FINE の幅の絵の i 番目の点が数字の中か */
export function packShape(on: (i: number) => boolean, w: number, h: number): Uint8Array {
  const S = FINE, N = w * h * S * S;
  const a = new Float64Array(N), b = new Float64Array(N);
  for (let i = 0; i < N; i++) { const v = on(i); a[i] = v ? 1e9 : 0; b[i] = v ? 0 : 1e9; }
  edt(a, w * S, h * S); edt(b, w * S, h * S);
  const D = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0;
    for (let v = 0; v < S; v++) for (let t = 0; t < S; t++) { const j = (y * S + v) * w * S + x * S + t; s += Math.sqrt(a[j]) - Math.sqrt(b[j]); }
    D[y * w + x] = s / (S * S * S * CELL);
  }
  const at = (x: number, y: number) => D[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
  const byte = (v: number) => Math.max(0, Math.min(255, Math.round((v * 0.5 + 0.5) * 255)));
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    // 向きは広めにならして、角に線が出ないようにする
    let gx = 0, gy = 0;
    for (let r = 1; r <= 5; r++) for (let s = -r; s <= r; s++) { gx += at(x - r, y + s) - at(x + r, y + s); gy += at(x + s, y - r) - at(x + s, y + r); }
    const l = Math.hypot(gx, gy) || 1, o = (y * w + x) * 4;
    data[o] = byte(at(x, y) / RANGE); data[o + 1] = byte(gx / l); data[o + 2] = byte(gy / l); data[o + 3] = 255;
  }
  return data;
}
