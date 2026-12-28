import { AlphaType, ColorType, FilterMode, ImageFormat, MipmapMode, TileMode, type SkImage, type Skia } from '@shopify/react-native-skia';
import { shiftOf } from './filmColor';

/** filmColor.ts の develop と同じ式を、スマホの絵を描く部品（GPU）で計算する。1点ずつ JavaScript で計算すると、撮った直後に画面が何秒も止まるため */
const SKSL = `
uniform shader photo;
uniform float3 move;
uniform float size;
uniform float seed;
float s(float a, float b, float v) { return 0.3 * v + 178.5 * smoothstep(a, b, v / 255.0); }
float grain(float2 p) {
  float3 q = fract(float3(p.xyx) * 0.1031 + seed);
  q += dot(q, q.yzx + 33.33);
  return (fract((q.x + q.y) * q.z) - 0.5) * 26.0;
}
half4 main(float2 p) {
  float3 d = float3(photo.eval(p).rgb) * 255.0;
  float l0 = dot(d, float3(0.299, 0.587, 0.114));
  float t = smoothstep(15.0, 130.0, l0);
  float u = d.r - d.g + move.y * t;
  float v = (d.r + d.g) / 2.0 - d.b + move.z * t;
  float g0 = l0 + move.x - 0.356 * u + 0.114 * v;
  float3 c = clamp(float3(g0 + u, g0, g0 + u / 2.0 - v), 0.0, 255.0);
  c = float3(s(-0.08, 1.04, c.r), s(-0.08, 1.06, c.g), s(-0.1, 1.1, c.b));
  float l = dot(c, float3(0.299, 0.587, 0.114)) / 255.0;
  float n = grain(floor(p / size)) * (1.0 - 0.5 * l);
  c = float3(24.0 + c.r * 0.9 + 12.0 * l, 27.0 + c.g * 0.87 + 2.0 * l, 32.0 + c.b * 0.76 - 6.0 * l) + n;
  return half4(half3(clamp(c / 255.0, 0.0, 1.0)), 1.0);
}`;

export function filmImage(Sk: typeof Skia, image: SkImage, quality = 70, format = ImageFormat.JPEG): ArrayBuffer {
  const w = image.width(), h = image.height();
  const surface = (sw: number, sh: number) => {
    const s = Sk.Surface.MakeOffscreen(sw, sh) ?? Sk.Surface.Make(sw, sh);
    if (!s) throw new Error('film');
    return s;
  };
  // 平均の色は、小さくした写真で計算する
  const sw = 48, sh = Math.max(1, Math.round((sw * h) / w));
  const tiny = surface(sw, sh);
  tiny.getCanvas().drawImageRectOptions(image, Sk.XYWHRect(0, 0, w, h), Sk.XYWHRect(0, 0, sw, sh), FilterMode.Linear, MipmapMode.Linear);
  tiny.flush();
  const shot = tiny.makeImageSnapshot();
  const px = shot.readPixels(0, 0, { width: sw, height: sh, colorType: ColorType.RGBA_8888, alphaType: AlphaType.Unpremul });
  shot.dispose();
  tiny.dispose();
  if (!px) throw new Error('film');
  const sum = [0, 0, 0], n = px.length / 4;
  for (let i = 0; i < px.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += px[i + k];
  const [r, g, b] = sum.map((x) => x / n);
  const move = shiftOf(0.299 * r + 0.587 * g + 0.114 * b, r - g, (r + g) / 2 - b);

  const effect = Sk.RuntimeEffect.Make(SKSL);
  if (!effect) throw new Error('film');
  const big = surface(w, h), paint = Sk.Paint();
  paint.setShader(effect.makeShaderWithChildren([...move, Math.max(1, Math.round(w / 540)), Math.random()],
    [image.makeShaderOptions(TileMode.Clamp, TileMode.Clamp, FilterMode.Nearest, MipmapMode.None)]));
  big.getCanvas().drawPaint(paint);
  big.flush();
  const made = big.makeImageSnapshot();
  try { return new Uint8Array(made.encodeToBytes(format, quality)).buffer; } finally { made.dispose(); big.dispose(); }
}
