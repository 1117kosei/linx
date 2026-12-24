// Web版（リポジトリのルートの index.html・assets・_expo）を書き出し直す。使い方: cd mobile && node scripts/export-web.mjs
// GitHub Pages は /linx/ の下に置かれるので、CSSとJSは index.html に埋めこみ、残りのファイルは相対パスにする
import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const out = resolve(process.argv[2] ?? '..');
const dist = mkdtempSync(join(tmpdir(), 'linx-web-'));
execSync(`npx expo export --platform web --output-dir ${dist}`, { stdio: 'inherit' });

const made = readFileSync(join(dist, 'index.html'), 'utf8');
const relative = (s) => s.replaceAll('"/assets/', '"assets/').replaceAll('"/_expo/', '"_expo/');
const main = made.match(/<script src="\/([^"]+)"/)[1];
const css = readFileSync(join(dist, made.match(/<link rel="stylesheet" href="\/([^"]+)"/)[1]), 'utf8');
const js = relative(readFileSync(join(dist, main), 'utf8')).replaceAll('</script', '<\\/script');

// 頭の部分（アイコン・名前など）は今の index.html のものを使う
const now = readFileSync('../index.html', 'utf8');
const head = now.slice(0, now.indexOf('</style>', now.indexOf('id="expo-reset"')) + '</style>'.length);
writeFileSync(join(out, 'index.html'), `${head}
  <style>${css}</style>
  </head>
  <body>
    <noscript>Linxを使うには、JavaScriptをオンにしてください。</noscript>
    <div id="root"></div>
  <script>${js}</script>
<script>if("serviceWorker" in navigator)addEventListener("load",()=>navigator.serviceWorker.register("sw.js").catch(()=>{}));</script></body>
</html>
`);

for (const d of ['assets', '_expo']) {
  rmSync(join(out, d), { recursive: true, force: true });
  if (existsSync(join(dist, d))) cpSync(join(dist, d), join(out, d), { recursive: true });
}
// 埋めこんだぶんは置かない。あとから読みこむぶん（QRコードの読み取り）だけ残す
rmSync(join(out, '_expo/static/css'), { recursive: true, force: true });
rmSync(join(out, main), { force: true });
rmSync(join(out, '_expo/.routes.json'), { force: true });
for (const f of readdirSync(join(out, '_expo/static/js/web'))) {
  const p = join(out, '_expo/static/js/web', f);
  writeFileSync(p, relative(readFileSync(p, 'utf8')));
}
// キャッシュの名前を1つ進めて、前の版が残らないようにする
if (existsSync(join(out, 'sw.js'))) {
  const sw = join(out, 'sw.js');
  writeFileSync(sw, readFileSync(sw, 'utf8').replace(/linx-v(\d+)/, (_, n) => `linx-v${Number(n) + 1}`));
}
rmSync(dist, { recursive: true, force: true });
