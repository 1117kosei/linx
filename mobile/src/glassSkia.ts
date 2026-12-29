import { AlphaType, ColorType, FilterMode, MipmapMode, TileMode, type SkCanvas, type SkImage, type Skia, type SkRuntimeEffect } from '@shopify/react-native-skia';
import { birthShape } from './components/BirthPhoto';
import { DIGITS, H as TALL } from './components/DayNumber';
import { CELL, type GlassMark, PAD, RANGE, type Wave } from './glassField';
import type { Sheet } from './photoSheets';

/** スマホアプリ版のガラスの数字。Web版（glass.ts）と同じ計算を、Skia で描く。長さの単位は画面の pt */
const WAVES = `
uniform float2 res;
uniform float4 rip;
uniform float dpr;
float crest(float2 at) { return (length(at - rip.xy) - rip.z) / 15.0; }
float3 wave(float2 at) {
  float2 v = at - rip.xy; float z = crest(at), e = exp(-z * z * 0.32) * rip.w;
  v /= length(v) + 0.001;
  return float3(v * sin(z * 2.1) * e, cos(z * 2.1 + 0.6) * e * dot(v, float2(-0.55, -0.83)));
}`;
const RIPPLE = `
uniform shader face;${WAVES}
half4 main(float2 px) {
  float3 v = wave(px); float z = crest(px), A = smoothstep(0.004, 0.04, exp(-z * z * 0.32));
  float3 c = float3(face.eval(clamp(px - v.xy, res * 0.001, res * 0.999) * dpr).rgb);
  return half4(half3(clamp(c + max(v.z, 0.0) * 0.028 + min(v.z, 0.0) * 0.014, 0.0, 1.0) * A), half(A));
}`;
const GLASS = `
uniform shader under;
uniform shader num;${WAVES}
uniform float2 pos;
uniform float2 size;
uniform float2 grid;
uniform float rot;
uniform float h;
uniform float edgeDpr;
float3 ph(float2 at) { return float3(under.eval(clamp(at - wave(at).xy, res * 0.001, res * 0.999) * dpr).rgb); }
half4 main(float2 p) {
  const float fat = 0.022, edge = 0.1, bend = 0.62, milk = 0.1, gloss = 0.9;
  float2 q = p / size + 0.5;
  float c = cos(rot), s = sin(rot);
  float2 px = float2(c * p.x - s * p.y, s * p.x + c * p.y) + pos;
  float3 t = float3(num.eval(q * grid).rgb); float d = (t.r - 0.5) * ${(2 * RANGE).toFixed(2)} + fat;
  float2 g = (t.gb - 0.5) * 2.0, n = float2(c * g.x - s * g.y, s * g.x + c * g.y);
  float aa = max(1.1 / (h * edgeDpr), 0.006), in_ = smoothstep(-aa, aa, d);
  float k = clamp(d / edge, 0.0, 1.0), slope = pow(1.0 - k, 2.0) * (1.0 + 0.6 * k);
  float2 off = -n * slope * bend * h;
  float3 col = float3(ph(px + off * 1.05).r, ph(px + off).g, ph(px + off * 0.95).b);
  float lum = dot(col, float3(0.3, 0.59, 0.11));
  col = mix(float3(lum), col, 1.18) * 1.05; col = mix(col, float3(1.0), milk);
  float2 L = normalize(float2(-0.55, -0.83)); float a = dot(n, L);
  float up = pow(max(a, 0.0), 1.3), dn = pow(max(-a, 0.0), 1.8);
  float w = max(2.2 / h, 0.02), rim = exp(-max(d, 0.0) / w * 1.6);
  col += (float3(1.0) - col * 0.55) * rim * (0.05 + 0.62 * up + 0.30 * dn);
  float3 N = normalize(float3(n * slope * 1.5, 1.0)); float sp = pow(max(dot(N, normalize(float3(L * 0.95, 1.0))), 0.0), 46.0);
  col += gloss * sp * 0.55 * smoothstep(0.0, 0.35, slope);
  col -= 0.10 * slope * max(-a, 0.0) * (1.0 - rim);
  float sh = (float(num.eval((q - float2(0.0, 0.035)) * grid).r) - 0.5) * ${(2 * RANGE).toFixed(2)};
  float shadow = 0.20 * exp(-max(-sh, 0.0) * 13.0);
  return half4(half3(clamp(col, 0.0, 1.0) * in_), half(mix(shadow, 1.0, in_)));
}`;

/** assets/glass-digits.png の中の、数字1つ（10は点）の横の場所。作るのは scripts/glass-digits.cjs */
const DOT = { l: 0, r: 126, d: 'M0 -126H126V0H0Z' };
export const GLYPHS = [...DIGITS, DOT].map(({ l, r, d }) => ({ l, d, w: Math.ceil(((r - l) / TALL + 2 * PAD) * CELL) }));
export const HIGH = Math.round((1 + 2 * PAD) * CELL);
const starts = GLYPHS.map((_, i) => GLYPHS.slice(0, i).reduce((s, g) => s + g.w, 0));
const ALL = GLYPHS.reduce((s, g) => s + g.w, 0);
export const ATLAS = { starts, w: ALL };

export type Shape = { image: SkImage; w: number; h: number; W: number };
export type Photos = { under: SkImage; face: () => SkImage; w: number; h: number; dpr: number };

export function makeGlass(Sk: typeof Skia, atlas: SkImage) {
  const effect = (src: string): SkRuntimeEffect => { const e = Sk.RuntimeEffect.Make(src); if (!e) throw new Error('glass'); return e; };
  const ripple = effect(RIPPLE), glass = effect(GLASS);
  const info = (width: number, height: number) => ({ width, height, colorType: ColorType.RGBA_8888, alphaType: AlphaType.Unpremul });
  const px = atlas.readPixels(0, 0, info(ALL, HIGH)) as Uint8Array | null;
  if (!px || atlas.width() !== ALL || atlas.height() !== HIGH) throw new Error('glass');
  const shapes = new Map<string, Shape>();
  /** 1文字ずつの形を並べて、4.12 の形にする。どの点も、いちばん近い文字のものを使う */
  const shapeOf = (month: number, day: number): Shape => {
    const key = `${month}.${day}`, had = shapes.get(key);
    if (had) return had;
    const { items, W: wide } = birthShape(month, day), W = wide / TALL, w = Math.round((W + 2 * PAD) * CELL), h = HIGH;
    const data = new Uint8Array(w * h * 4);
    for (let i = 0; i < data.length; i += 4) { data[i + 1] = data[i + 2] = 128; data[i + 3] = 255; }
    for (const it of items) {
      const g = GLYPHS[it.n], x0 = Math.round(((it.x + g.l) / TALL) * CELL), from = Math.max(0, -x0), to = Math.min(g.w, w - x0);
      for (let y = 0; y < h; y++) {
        let a = (y * ALL + starts[it.n] + from) * 4, o = (y * w + x0 + from) * 4;
        for (let x = from; x < to; x++, a += 4, o += 4) if (px[a] > data[o]) { data[o] = px[a]; data[o + 1] = px[a + 1]; data[o + 2] = px[a + 2]; }
      }
    }
    const image = Sk.Image.MakeImage(info(w, h), Sk.Data.fromBytes(data), w * 4);
    if (!image) throw new Error('glass');
    const made = { image, w, h, W };
    shapes.set(key, made);
    return made;
  };
  const shade = (im: SkImage) => im.makeShaderOptions(TileMode.Clamp, TileMode.Clamp, FilterMode.Linear, MipmapMode.None);
  /** 数字と波紋を描く。sharp=画面の1ptが何ピクセルか */
  return (canvas: SkCanvas, photos: Photos, marks: GlassMark[], sharp: number, wave?: Wave | null) => {
    const waves = [photos.w, photos.h, ...(wave ? [wave.x, wave.y, wave.r, wave.power] : [0, 0, -1e5, 0]), photos.dpr];
    const paint = Sk.Paint();
    if (wave) {
      paint.setShader(ripple.makeShaderWithChildren(waves, [shade(photos.face())]));
      canvas.drawRect(Sk.XYWHRect(0, 0, photos.w, photos.h), paint);
    }
    const under = shade(photos.under);
    for (const m of marks) {
      const h = m.size * m.scale;
      if (h * sharp < 1) continue;
      const s = shapeOf(m.month, m.day), w = (s.W + 2 * PAD) * h, tall = (1 + 2 * PAD) * h;
      paint.setShader(glass.makeShaderWithChildren([...waves, m.x, m.y, w, tall, s.w, s.h, m.rot, h, sharp], [under, shade(s.image)]));
      canvas.save();
      canvas.translate(m.x, m.y);
      canvas.rotate((m.rot * 180) / Math.PI, 0, 0);
      canvas.drawRect(Sk.XYWHRect(-w / 2, -tall / 2, w, tall), paint);
      canvas.restore();
    }
  };
}

/** 下の写真と同じ並びの絵を作る。under=ガラスの中に見える、写真どうしの間の白い線がないもの、face=見えているままのもの（波紋のときだけ作る） */
export async function copySheets(Sk: typeof Skia, sheets: Sheet[], load: (src: NonNullable<Sheet['cells'][number]['src']>) => Promise<SkImage>, w: number, h: number, dpr: number): Promise<Photos | null> {
  const ims = await Promise.all(sheets.map((s) => Promise.all(s.cells.map((c) => (c.src ? load(c.src) : null)))));
  if (!ims.some((s) => s.some((im) => im))) return null;
  const make = (line: boolean) => {
    // 描く係とは別の所で作るので、GPU ではなくふつうのメモリの絵にする
    const surface = Sk.Surface.Make(Math.round(w * dpr), Math.round(h * dpr));
    if (!surface) throw new Error('glass');
    const c = surface.getCanvas(), paint = Sk.Paint();
    c.scale(dpr, dpr);
    sheets.forEach((s, k) => {
      c.save();
      c.translate(s.x, s.y); c.rotate((s.rot * 180) / Math.PI, 0, 0); c.scale(s.k, s.k); c.translate(-s.w / 2, -s.h / 2);
      paint.setColor(Sk.Color(s.bg));
      c.drawRect(Sk.XYWHRect(0, 0, s.w, s.h), paint);
      s.cells.forEach((b, i) => {
        const im = ims[k][i], [l, t, r, d] = line ? [0, 0, 0, 0] : b.gap;
        if (!im) return;
        const z = Math.max(b.w / im.width(), b.h / im.height()), sw = b.w / z, sh = b.h / z;
        c.drawImageRectOptions(im, Sk.XYWHRect((im.width() - sw) / 2, (im.height() - sh) / 2, sw, sh), Sk.XYWHRect(b.x - l, b.y - t, b.w + l + r, b.h + t + d), FilterMode.Linear, MipmapMode.Linear);
      });
      c.restore();
    });
    surface.flush();
    return surface.makeImageSnapshot();
  };
  let face: SkImage | null = null;
  return { under: make(false), face: () => (face ??= make(true)), w, h, dpr };
}
