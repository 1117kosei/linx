// Web版を書き出し直す: 本物版（ルートの index.html・assets・_expo）と、見本データのデモ版（demo/index.html）。使い方: cd mobile && node scripts/export-web.mjs
// GitHub Pages は /linx/ の下に置かれるので、CSSとJSは index.html に埋めこみ、残りのファイルは相対パスにする
import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const out = resolve(process.argv[2] ?? '..');
const relative = (s) => s.replaceAll('"/assets/', '"assets/').replaceAll('"/_expo/', '"_expo/');
// 頭の部分（アイコン・名前など）は今の index.html のものを使う
const now = readFileSync('../index.html', 'utf8');
const head = now.slice(0, now.indexOf('</style>', now.indexOf('id="expo-reset"')) + '</style>'.length);
const SW = '<script>if("serviceWorker" in navigator)addEventListener("load",()=>navigator.serviceWorker.register("sw.js").catch(()=>{}));</script>';
// 開いた人数を数える（app.visits）。でたらめな番号をブラウザに1つ作り、1日1回だけ送る。名前やアカウントは送らない。公開しているURLで開いたときだけ
const config = readFileSync('src/config.ts', 'utf8');
const [, server] = config.match(/SUPABASE_URL \?\? '([^']+)'/), [, key] = config.match(/PUBLISHABLE_KEY \?\? '([^']+)'/);
const count = (site) => `<script>(()=>{try{if(location.hostname!=="1117kosei.github.io"||navigator.webdriver)return;const s=localStorage,d=new Date().toDateString(),k="linx.visit.${site}";if(s.getItem(k)===d)return;const w=s.getItem("linx.visitor")||crypto.randomUUID();s.setItem("linx.visitor",w);fetch("${server}/rest/v1/rpc/count_visit",{method:"POST",headers:{apikey:"${key}","content-type":"application/json"},body:JSON.stringify({p_site:"${site}",p_who:w})}).then(r=>{if(r.ok)s.setItem(k,d)}).catch(()=>{})}catch{}})()</script>\n`;
function page(dist, head, tail) {
  const made = readFileSync(join(dist, 'index.html'), 'utf8');
  const main = made.match(/<script src="\/([^"]+)"/)[1];
  const css = readFileSync(join(dist, made.match(/<link rel="stylesheet" href="\/([^"]+)"/)[1]), 'utf8');
  const js = relative(readFileSync(join(dist, main), 'utf8')).replaceAll('</script', '<\\/script');
  return { main, html: `${head}
  <style>${css}</style>
  </head>
  <body>
    <noscript>Linxを使うには、JavaScriptをオンにしてください。</noscript>
    <div id="root"></div>
  <script>${js}</script>
${tail}</body>
</html>
` };
}
function build(env) {
  const dist = mkdtempSync(join(tmpdir(), 'linx-web-'));
  // --clear: 環境変数だけ変えたときに、前の書き出しの中身が使い回されないようにする
  execSync(`npx expo export --platform web --clear --output-dir ${dist}`, { stdio: 'inherit', env: { ...process.env, ...env } });
  return dist;
}

const dist = build({});
const { main, html } = page(dist, head, `${SW}\n${count('web')}`);
writeFileSync(join(out, 'index.html'), html);

// デモ版: サーバーの場所を空にして書き出す。写真と音とアイコンは本物版と同じファイルを使う
const demo = build({ EXPO_PUBLIC_SUPABASE_URL: '' });
const up = (h) => h.replaceAll('"assets/', '"../assets/').replaceAll('"_expo/', '"../_expo/').replaceAll('href="icons/', 'href="../icons/')
  .replace(/\s*<link rel="manifest"[^>]*>/, '').replace('<title>Linx</title>', '<title>Linx デモ</title>').replace('app-title" content="Linx"', 'app-title" content="Linx デモ"');
mkdirSync(join(out, 'demo'), { recursive: true });
writeFileSync(join(out, 'demo/index.html'), up(page(demo, head, count('demo')).html));
rmSync(demo, { recursive: true, force: true });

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
