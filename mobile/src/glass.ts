import { birthShape } from './components/BirthPhoto';
import { H as TALL, TOP } from './components/DayNumber';
import { CELL, FINE, type GlassMark, packShape, PAD, RANGE, type Wave } from './glassField';

/**
 * 写真の上の誕生日の数字を、ぷっくりしたガラス（Liquid Glass 風）に描く（Web版）。スマホアプリ版は、同じ計算を glassSkia.ts に書いてある。見た目を変えるときは両方直す。
 * Safari は backdrop-filter でうしろをゆがませられないので、写真をもう1枚絵にして渡し、WebGL で自分で曲げる。
 * 同時に使える WebGL の数には限りがあるので、画面に出さない1枚で描いて、投稿ごとの canvas へ写す
 */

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

type Shape = { data: Uint8Array; w: number; h: number; W: number };
const shapes = new Map<string, Shape>();
/** 数字の形: R=ふちまでの距離（内側がプラス）、GB=外向きの向き */
function shapeOf(month: number, day: number): Shape {
  const key = `${month}.${day}`, had = shapes.get(key);
  if (had) return had;
  const { d, W: wide } = birthShape(month, day);
  const S = FINE, k = CELL / TALL, W = wide / TALL;
  const w = Math.round((W + 2 * PAD) * CELL), h = Math.round((1 + 2 * PAD) * CELL);
  const cv = document.createElement('canvas');
  cv.width = w * S; cv.height = h * S;
  const c = cv.getContext('2d', { willReadFrequently: true })!;
  c.scale(S, S); c.translate(PAD * CELL, PAD * CELL); c.scale(k, k); c.translate(0, TOP);
  c.fill(new Path2D(d));
  const im = c.getImageData(0, 0, w * S, h * S).data;
  const data = packShape((i) => im[i * 4 + 3] > 127, w, h);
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
