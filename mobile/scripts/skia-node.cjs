// アプリの TypeScript と Skia を、パソコンの Node で動かす準備（glass-digits.cjs から使う）
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module');
const ts = require('typescript');

const root = path.resolve(__dirname, '..'), lib = path.join(root, 'node_modules/@shopify/react-native-skia/lib/commonjs');
const blank = path.join(__dirname, 'skia-node.cjs#blank');
const find = Module._resolveFilename;
Module._resolveFilename = function (name, ...rest) {
  if (name === '@shopify/react-native-skia') return require.resolve(path.join(lib, 'skia/types'));
  if (name.startsWith('react-native') || name.startsWith('expo') || name.startsWith('@rn-primitives') || name.startsWith('@/') || name.includes('nativecn') || /\.(jpg|png|m4a|mp3|wav|caf)$/.test(name)) return blank;
  return find.call(this, name, ...rest);
};
// 画面の部品は使わないので、何を呼んでも空のものにする
const nothing = new Proxy(function () {}, { get: (_, k) => (k === '__esModule' ? false : k === Symbol.toPrimitive ? () => '' : nothing), apply: () => nothing, construct: () => nothing });
require.cache[blank] = { id: blank, filename: blank, loaded: true, exports: nothing };
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (m, file) => m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: 1, target: 9, jsx: 2, esModuleInterop: true } }).outputText, file);

exports.root = root;
exports.skia = async () => {
  await require(path.join(lib, 'web/LoadSkiaWeb')).LoadSkiaWeb();
  return require(path.join(lib, 'skia/web')).JsiSkApi(global.CanvasKit);
};
