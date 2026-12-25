import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import type { Photo } from './data';
import { srcOf } from './components/Neon';

/** 写真の色を変えられるか。canvas を使うので、いまは Web版だけ */
export const canFilm = Platform.OS === 'web';

const between = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, x: number) => { const t = between((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const curve = (f: (v: number) => number) => Float32Array.from({ length: 256 }, (_, v) => f(v));
const s = (a: number, b: number) => curve((v) => 0.3 * v + 0.7 * 255 * smooth(a, b, v / 255));
const RED = s(-0.08, 1.04), GREEN = s(-0.08, 1.06), BLUE = s(-0.1, 1.1);
const TINT = curve((l) => smooth(15, 130, l)); // 暗い所（黒髪など）には色を移さない

/** どの写真もここへ少し寄せる（明るさ、赤−緑、黄−青 の平均）。いっしょに撮った写真どうしの色が近づく */
const GOAL = [128, 20, 24];

/** フィルムの色にする。黒は少し浮かせて、明るい所はあたたかく、全体にざらつきを足す */
export function develop(d: Uint8ClampedArray, w: number) {
  const sum = [0, 0, 0];
  let n = 0;
  for (let i = 0; i < d.length; i += 64, n++) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    sum[0] += 0.299 * r + 0.587 * g + 0.114 * b;
    sum[1] += r - g;
    sum[2] += (r + g) / 2 - b;
  }
  // 夜の写真が白っぽくならないように、明るさを変えるのは少しだけ
  const dl = between((GOAL[0] - sum[0] / n) * 0.25, -14, 14), du = between((GOAL[1] - sum[1] / n) * 0.4, -24, 24), dv = between((GOAL[2] - sum[2] / n) * 0.4, -30, 30);
  const size = Math.max(1, Math.round(w / 540)); // ざらつきの粒の大きさ
  const cols = Math.ceil(w / size), grain = new Float32Array(cols);
  for (let y = 0, i = 0; i < d.length; y++) {
    if (y % size === 0) for (let k = 0; k < cols; k++) grain[k] = (Math.random() - 0.5) * 26;
    for (let x = 0; x < w; x++, i += 4) {
      const l0 = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2], t = TINT[l0 | 0];
      const u = d[i] - d[i + 1] + du * t, v = (d[i] + d[i + 1]) / 2 - d[i + 2] + dv * t;
      const g0 = l0 + dl - 0.356 * u + 0.114 * v;
      const r = RED[between(g0 + u, 0, 255) | 0], g = GREEN[between(g0, 0, 255) | 0], b = BLUE[between(g0 + u / 2 - v, 0, 255) | 0];
      const l = (0.299 * r + 0.587 * g + 0.114 * b) / 255, noise = grain[(x / size) | 0] * (1 - 0.5 * l);
      d[i] = 24 + r * 0.9 + 12 * l + noise;
      d[i + 1] = 27 + g * 0.87 + 2 * l + noise;
      d[i + 2] = 32 + b * 0.76 - 6 * l + noise;
    }
  }
}

/** 写真1枚をフィルムの色にした JPEG */
export async function filmJpeg(uri: string): Promise<Blob> {
  const url = URL.createObjectURL(await (await fetch(uri)).blob());
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const el = document.createElement('canvas');
    el.width = img.naturalWidth;
    el.height = img.naturalHeight;
    const c = el.getContext('2d', { willReadFrequently: true })!;
    c.drawImage(img, 0, 0);
    const px = c.getImageData(0, 0, el.width, el.height);
    develop(px.data, el.width);
    c.putImageData(px, 0, 0);
    return await new Promise((ok, no) => el.toBlob((b) => (b ? ok(b) : no(new Error('film'))), 'image/jpeg', 0.7));
  } finally { URL.revokeObjectURL(url); }
}

async function filmed(photo: Photo): Promise<Photo> {
  if (photo.kind === 'composite') return { ...photo, parts: await Promise.all(photo.parts.map(filmed)) };
  const src: unknown = srcOf(photo);
  const uri = typeof src === 'string' ? src : (src as { uri?: string } | undefined)?.uri;
  return uri ? { kind: 'uri', uri: URL.createObjectURL(await filmJpeg(uri)) } : photo;
}

/** 見本データ版で使う: 並んだ写真を、on の間だけ全部フィルムの色にして見せる */
export function useFilm(photo: Photo | null, on: boolean) {
  const [made, setMade] = useState<{ from: Photo; photo: Photo } | null>(null);
  const need = on && !!photo && made?.from !== photo;
  useEffect(() => {
    if (!need || !photo) return;
    let off = false;
    filmed(photo).catch(() => photo).then((p) => { if (!off) setMade({ from: photo, photo: p }); });
    return () => { off = true; };
  }, [need, photo]);
  return { shown: on && made && made.from === photo ? made.photo : photo, busy: need };
}
