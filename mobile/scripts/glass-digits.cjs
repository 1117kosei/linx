// ガラスの数字の形（assets/glass-digits.png）を作り直す。DayNumber.tsx の DIGITS か glassField.ts を変えたら実行する。使い方: cd mobile && node scripts/glass-digits.cjs
// Web版はブラウザの中で計算するが、スマホアプリ版では時間がかかって画面が止まるので、先に作っておく
const fs = require('node:fs'), path = require('node:path');
const { root, skia } = require('./skia-node.cjs');

skia().then((Sk) => {
  const { CELL, FINE, PAD, packShape } = require('../src/glassField.ts');
  const { ATLAS, GLYPHS, HIGH } = require('../src/glassSkia.ts');
  const { H, TOP } = require('../src/components/DayNumber.tsx');
  const all = new Uint8Array(ATLAS.w * HIGH * 4);
  GLYPHS.forEach((g, i) => {
    const W = g.w * FINE, surface = Sk.Surface.Make(W, HIGH * FINE), c = surface.getCanvas(), k = CELL / H;
    c.scale(FINE, FINE); c.translate(PAD * CELL, PAD * CELL); c.scale(k, k); c.translate(-g.l, TOP);
    const paint = Sk.Paint();
    paint.setAntiAlias(true);
    c.drawPath(Sk.Path.MakeFromSVGString(g.d), paint);
    surface.flush();
    const im = surface.makeImageSnapshot().readPixels(0, 0, { width: W, height: HIGH * FINE, colorType: 4, alphaType: 3 });
    const data = packShape((p) => im[p * 4 + 3] > 127, g.w, HIGH);
    // 向きを使うのは数字の中とふちだけなので、外側は消してファイルを小さくする
    for (let o = 0; o < data.length; o += 4) if (data[o] < 100) data[o + 1] = data[o + 2] = 128;
    for (let y = 0; y < HIGH; y++) all.set(data.subarray(y * g.w * 4, (y + 1) * g.w * 4), (y * ATLAS.w + ATLAS.starts[i]) * 4);
  });
  const image = Sk.Image.MakeImage({ width: ATLAS.w, height: HIGH, colorType: 4, alphaType: 3 }, Sk.Data.fromBytes(all), ATLAS.w * 4);
  fs.writeFileSync(path.join(root, 'assets/glass-digits.png'), image.encodeToBytes(4, 100));
  console.log(`${ATLAS.w}x${HIGH}`);
});
