// 写真を見分ける「目」。写真を外に送らず、サーバーの中だけで見分ける。build.sh で ../eye.js にまとめる。
// 見分ける力は nsfwjs（MIT）の MobileNetV2Mid。重み（約4MB）はここには入れず、open() で受け取る
import * as tf from '@tensorflow/tfjs-core';
import { setWasmPaths } from '@tensorflow/tfjs-backend-wasm';
import { loadGraphModel } from '@tensorflow/tfjs-converter';
import decode, { init } from '@jsquash/jpeg/decode.js';
import def from 'nsfw-model';
import tfWasm from '@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm-simd.wasm';
import jpgWasm from '@jsquash/jpeg/codec/dec/mozjpeg_dec.wasm';

// 写真を開く部品が使う入れ物。ブラウザにはあるが、サーバーにはない
globalThis.ImageData ??= class { constructor(data, width, height) { Object.assign(this, { data, width, height }); } };

const SIZE = 224;
const NAMES = ['drawing', 'hentai', 'neutral', 'porn', 'sexy'];

/** 写真を SIZE×SIZE に縮めて 0〜1 の数にする */
function shrink({ data, width, height }) {
  const out = new Float32Array(SIZE * SIZE * 3);
  const kx = (width - 1) / (SIZE - 1), ky = (height - 1) / (SIZE - 1);
  for (let y = 0, i = 0; y < SIZE; y++) {
    const fy = y * ky, y0 = Math.floor(fy), y1 = Math.min(y0 + 1, height - 1), b = fy - y0;
    for (let x = 0; x < SIZE; x++) {
      const fx = x * kx, x0 = Math.floor(fx), x1 = Math.min(x0 + 1, width - 1), a = fx - x0;
      for (let c = 0; c < 3; c++) {
        const p = (yy, xx) => data[(yy * width + xx) * 4 + c];
        out[i++] = ((p(y0, x0) * (1 - a) + p(y0, x1) * a) * (1 - b) + (p(y1, x0) * (1 - a) + p(y1, x1) * a) * b) / 255;
      }
    }
  }
  return out;
}

/** 重みを受け取って、見る準備をする。返すのは「JPEG を見て、それぞれらしさ（0〜1、足すと1）を返す」関数 */
export async function open(weightData) {
  // Node.js とまちがえてファイルを読みに行かないように、動く場所を教えておく
  tf.env().setPlatform('edge', {
    fetch: (path) => fetch(path), now: () => performance.now(), isTypedArray: (a) => ArrayBuffer.isView(a) && !(a instanceof DataView),
    encode: (t) => new TextEncoder().encode(t), decode: (b) => new TextDecoder().decode(b), setTimeoutCustom: (f, ms) => setTimeout(f, ms),
  });
  tf.env().set('WASM_HAS_MULTITHREAD_SUPPORT', false);
  setWasmPaths({ 'tfjs-backend-wasm-simd.wasm': tfWasm, 'tfjs-backend-wasm.wasm': tfWasm, 'tfjs-backend-wasm-threaded-simd.wasm': tfWasm });
  await tf.setBackend('wasm');
  await init(await WebAssembly.compile(await (await fetch(jpgWasm)).arrayBuffer()));
  const model = await loadGraphModel({ load: async () => ({ ...def, weightSpecs: def.weightsManifest.flatMap((g) => g.weights), weightData }) });
  return async (jpeg) => {
    const x = tf.tensor4d(shrink(await decode(jpeg)), [1, SIZE, SIZE, 3]);
    const y = model.predict(x);
    const v = await y.data();
    x.dispose(); y.dispose();
    return Object.fromEntries(NAMES.map((n, i) => [n, v[i]]));
  };
}
