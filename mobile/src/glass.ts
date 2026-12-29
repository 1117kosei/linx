import { birthShape } from './components/BirthPhoto';
import { H as TALL, TOP } from './components/DayNumber';

/**
 * 写真の上の誕生日の数字を、ぷっくりしたガラス（Liquid Glass 風）に描く。
 * Safari は backdrop-filter でうしろをゆがませられないので、写真をもう1枚絵にして渡し、WebGL で自分で曲げる。
 * 同時に使える WebGL の数には限りがあるので、画面に出さない1枚で描いて、投稿ごとの canvas へ写す
 */
/** 貼った所から広がる波紋: まん中、広がった半径、ゆらす強さ */
export type Wave = { x: number; y: number; r: number; power: number };
/** 波紋の見えている長さ（秒）と、t 秒後の形 */
export const WAVE = 1.5;
export const waveAt = (x: number, y: number, t: number): Wave => ({ x, y, r: 12 + 300 * t * (1 - t * 0.18), power: 9 * Math.min(1, t * 9) * Math.max(0, 1 - t / WAVE) ** 1.6 });

export type GlassMark = { month: number; day: number; x: number; y: number; size: number; rot: number; scale: number };

const PAD = 0.3; // 影のための余白（数字の高さを1とする）
const CELL = 200; // 数字の形を持っておく細かさ（高さのピクセル）
const RANGE = 0.3; // ふちからの距離をどこまで持つか

const VERT = `#version 300 es
  in vec2 p; uniform vec2 res,pos,size; uniform float rot; out vec2 q; out vec2 px;
  void main(){ q=p; vec2 v=(p-.5)*size; float c=cos(rot),s=sin(rot); v=vec2(c*v.x-s*v.y,s*v.x+c*v.y)+pos; px=v; gl_Position=vec4(v.x/res.x*2.-1.,1.-v.y/res.y*2.,0,1); }`;
const FRAG = `#version 300 es
  precision highp float; in vec2 q,px; out vec4 o; uniform sampler2D under,num,face; uniform vec2 res; uniform vec4 rip; uniform float rot,h,dpr,mode;
  const float fat=.022,edge=.1,bend=.62,milk=.1,gloss=.9; // 太らせる量、丸いふちの幅、曲げる強さ、白さ、つや
  float crest(vec2 at){ return (length(at-rip.xy)-rip.z)/(15.*dpr); }
  vec3 wave(vec2 at){ vec2 v=at-rip.xy; float z=crest(at), e=exp(-z*z*.32)*rip.w; v/=length(v)+.001; return vec3(v*sin(z*2.1)*e, cos(z*2.1+.6)*e/dpr*dot(v,vec2(-.55,-.83))); } // xy=ずらす量、z=波の光
  vec3 ph(vec2 at){ return texture(under,clamp((at-wave(at).xy)/res,.001,.999)).rgb; }
  void main(){
    if(mode<.5){ // 波紋の輪の所だけ、ゆれた写真を重ねる。ほかは下の本物の写真のまま
      vec3 v=wave(px); float z=crest(px), A=smoothstep(.004,.04,exp(-z*z*.32));
      o=vec4(clamp(texture(face,clamp((px-v.xy)/res,.001,.999)).rgb+max(v.z,0.)*.028+min(v.z,0.)*.014,0.,1.)*A,A); return; }
    vec4 t=texture(num,q); float d=(t.r-.5)*${(2 * RANGE).toFixed(2)}+fat;       // 内側がプラス
    vec2 g=(t.gb-.5)*2.; float c=cos(rot),s=sin(rot); vec2 n=vec2(c*g.x-s*g.y,s*g.x+c*g.y); // 外向き
    float aa=max(1.1/h,.006); float in_=smoothstep(-aa,aa,d);         // ふちはうすく溶ける
    float k=clamp(d/edge,0.,1.), slope=pow(1.-k,2.)*(1.+.6*k);
    vec2 off=-n*slope*bend*h;                                                      // ふちほど内側の景色をひっぱる
    vec3 col=vec3(ph(px+off*1.05).r,ph(px+off).g,ph(px+off*.95).b);
    float lum=dot(col,vec3(.3,.59,.11));
    col=mix(vec3(lum),col,1.18)*1.05; col=mix(col,vec3(1),milk);
    vec2 L=normalize(vec2(-.55,-.83)); float a=dot(n,L);
    float up=pow(max(a,0.),1.3), dn=pow(max(-a,0.),1.8);
    float w=max(2.2*dpr/h,.02), rim=exp(-max(d,0.)/w*1.6);                          // 線ではなく、内側へ消えていく光
    col+=(vec3(1)-col*.55)*rim*(.05+.62*up+.30*dn);
    vec3 N=normalize(vec3(n*slope*1.5,1.)); float sp=pow(max(dot(N,normalize(vec3(L*.95,1.))),0.),46.);
    col+=gloss*sp*.55*smoothstep(0.,.35,slope);
    col-=.10*slope*max(-a,0.)*(1.-rim);                                            // 下がわの厚み
    float sh=(texture(num,q-vec2(0,.035)).r-.5)*${(2 * RANGE).toFixed(2)};
    float shadow=.20*exp(-max(-sh,0.)*13.);
    float A=mix(shadow,1.,in_); o=vec4(min(col,1.)*in_,A);                                 // かけ算ずみアルファ
  }`;

// 1本の列の距離変換（Felzenszwalb）
function edt(f: Float64Array, w: number, h: number) {
  const run = (n: number, at: number, step: number) => { const v = new Int32Array(n), z = new Float64Array(n + 1), g = new Float64Array(n); for (let i = 0; i < n; i++) g[i] = f[at + i * step];
    let k = 0; z[0] = -1e20; z[1] = 1e20;
    for (let q = 1; q < n; q++) { let s; do { const r = v[k]; s = (g[q] + q * q - g[r] - r * r) / (2 * q - 2 * r); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = 1e20; }
    for (let q = 0, j = 0; q < n; q++) { while (z[j + 1] < q) j++; f[at + q * step] = (q - v[j]) ** 2 + g[v[j]]; } };
  for (let x = 0; x < w; x++) run(h, x, w);
  for (let y = 0; y < h; y++) run(w, y * w, 1);
}

type Shape = { data: Uint8Array; w: number; h: number; W: number };
const shapes = new Map<string, Shape>();
/** 数字の形: R=ふちまでの距離（内側がプラス）、GB=外向きの向き */
function shapeOf(month: number, day: number): Shape {
  const key = `${month}.${day}`, had = shapes.get(key);
  if (had) return had;
  const { d, W: wide } = birthShape(month, day);
  const S = 2, k = CELL / TALL, W = wide / TALL;
  const w = Math.round((W + 2 * PAD) * CELL), h = Math.round((1 + 2 * PAD) * CELL);
  const cv = document.createElement('canvas');
  cv.width = w * S; cv.height = h * S;
  const c = cv.getContext('2d', { willReadFrequently: true })!;
  c.scale(S, S); c.translate(PAD * CELL, PAD * CELL); c.scale(k, k); c.translate(0, TOP);
  c.fill(new Path2D(d));
  const im = c.getImageData(0, 0, w * S, h * S).data, N = w * h * S * S;
  const a = new Float64Array(N), b = new Float64Array(N);
  for (let i = 0; i < N; i++) { const on = im[i * 4 + 3] > 127; a[i] = on ? 1e9 : 0; b[i] = on ? 0 : 1e9; }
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
  const made = { data, w, h, W };
  shapes.set(key, made);
  return made;
}

type Glass = { gl: WebGL2RenderingContext; canvas: HTMLCanvasElement; u: (n: string) => WebGLUniformLocation | null; under: WebGLTexture; from: HTMLCanvasElement | null; face: WebGLTexture; faceFrom: HTMLCanvasElement | null; nums: Map<string, WebGLTexture> };
let glass: Glass | null | undefined;

function start(): Glass | null {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { antialias: false, premultipliedAlpha: true });
  if (!gl) return null;
  const pr = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src); gl.compileShader(sh); gl.attachShader(pr, sh);
  }
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(pr, 'p');
  gl.enableVertexAttribArray(p);
  gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  const u = (n: string) => gl.getUniformLocation(pr, n);
  gl.uniform1i(u('under'), 0); gl.uniform1i(u('num'), 1); gl.uniform1i(u('face'), 2);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  // スマホがほかのアプリに回したなどで使えなくなったら、次に描くときに作り直す
  canvas.addEventListener('webglcontextlost', () => { glass = undefined; });
  return { gl, canvas, u, under: texture(gl, 0), from: null, face: texture(gl, 2), faceFrom: null, nums: new Map() };
}
function texture(gl: WebGL2RenderingContext, unit: number) {
  const t = gl.createTexture()!;
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  return t;
}

/** under（下の写真）を曲げながら、marks を out に描く。dpr=1ピクセルの細かさ。wave があれば、face（白い線も入った、見えているままの写真）をゆらす。描けなければ false */
export function drawGlass(out: HTMLCanvasElement, under: HTMLCanvasElement, marks: GlassMark[], dpr: number, wave?: Wave | null, face?: HTMLCanvasElement | null) {
  if (glass === undefined || glass?.gl.isContextLost()) glass = start();
  const to = out.getContext('2d');
  if (!glass || !to) return false;
  const { gl, canvas, u, nums } = glass, W = out.width, H = out.height;
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  gl.viewport(0, 0, W, H);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  if (glass.from !== under) {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, glass.under);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, under);
    glass.from = under;
  }
  gl.uniform2f(u('res'), W, H);
  gl.uniform1f(u('dpr'), dpr);
  if (wave) gl.uniform4f(u('rip'), wave.x * dpr, wave.y * dpr, wave.r * dpr, wave.power * dpr); else gl.uniform4f(u('rip'), 0, 0, -1e5, 0);
  if (wave && face) {
    if (glass.faceFrom !== face) {
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, glass.face);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, face);
      glass.faceFrom = face;
    }
    gl.uniform1f(u('mode'), 0);
    gl.uniform1f(u('rot'), 0);
    gl.uniform2f(u('pos'), W / 2, H / 2);
    gl.uniform2f(u('size'), W, H);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  gl.uniform1f(u('mode'), 1);
  for (const m of marks) {
    const h = m.size * m.scale * dpr;
    if (h < 1) continue;
    const s = shapeOf(m.month, m.day), key = `${m.month}.${m.day}`;
    let t = nums.get(key);
    if (t) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t); } else {
      t = texture(gl, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, s.w, s.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, s.data);
      nums.set(key, t);
    }
    gl.uniform1f(u('h'), h);
    gl.uniform1f(u('rot'), m.rot);
    gl.uniform2f(u('pos'), m.x * dpr, m.y * dpr);
    gl.uniform2f(u('size'), (s.W + 2 * PAD) * h, (1 + 2 * PAD) * h);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  to.clearRect(0, 0, W, H);
  to.drawImage(canvas, 0, 0);
  return true;
}
