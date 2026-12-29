import { birthShape } from './components/BirthPhoto';
import { digitsOf, DIGITS, H, TOP } from './components/DayNumber';
import { type Foil, makeFoil } from './foil';

/**
 * 誕生日の日の数字を描く。balloon=風船（写真の色が映る。自分の「今日」の表と、誕生日の人のプロフィール）、candle=ろうそく（自分の「今日」の裏。寄せ書きを書いた人の数だけ火がともる）。
 * どちらも、数字を平らな形から「ふくらみ」に変えて、光の当たり方を1点ずつ計算する。スマホアプリ版は BirthdayDom.tsx（アプリの中の小さなブラウザ）で同じものを動かす
 */
export type Kind = 'balloon' | 'candle';
/** 数字の並び。n=DIGITS の番号（10は点）、x=ずらす量、W=全体の幅（文字の座標。高さは DayNumber の H） */
export type Layout = { items: { n: number; x: number }[]; W: number };
export function dayLayout(day: number): Layout {
  const a = Math.floor(day / 10), b = day % 10, { ink, W } = digitsOf(day);
  return { items: [{ n: a, x: -DIGITS[a].l }, { n: b, x: ink - DIGITS[b].r }], W };
}
/** 誕生日（12.29） */
export const birthLayout = (month: number, day: number): Layout => { const { items, W } = birthShape(month, day); return { items, W }; };
export type Scene = {
  /** 火の数（ろうそくだけ） */ lit: number;
  /** 吹き消した（ろうそくだけ） */ out: boolean;
  /** 息の強さ 0〜1。火がなびく（ろうそくだけ） */ wind?: number;
  /** 見えていて動いているか。false の間は時間が止まる */ active: boolean;
};
/** 描く範囲は、数字の枠（横350）よりまわりに広い。単位は枠の横幅を350としたもの */
export const BOX = 350, SIDE = 20, UP = 14, DOWN = 44;
/** 火の数の上限。これより多い人数は文字だけで見せる */
const MAX = 12;
const CANDLE = 0.83; // ろうそくは、上に火が入るように数字を少し小さくする

// ---------- 数字のふくらみ ----------
const FAT = 20, PAD = 70, G = 3.4; // 太らせる量、まわりの余白、マス目の大きさ（文字の座標）
const DOT = { l: 0, r: 126, d: 'M0 -63Q0 -126 63 -126Q126 -126 126 -63Q126 0 63 0Q0 0 0 -63Z' };
export type Puff = { x0: number; y0: number; w: number; h: number; data: Float32Array };
const puffs = new Map<number, Puff>();
/** x,y=ふくらみの傾き、z=高さの2乗の2倍、w=ふちまでの距離（内側がプラス） */
function puffOf(n: number): Puff {
  const had = puffs.get(n);
  if (had) return had;
  const g = n === 10 ? DOT : DIGITS[n], path = new Path2D(g.d), el = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  const pts: number[] = [];
  let run = 0;
  for (const part of g.d.split(/(?=M)/)) {
    el.setAttribute('d', part);
    const len = el.getTotalLength();
    for (let s = 0; s < len; s += 4) { const p = el.getPointAtLength(s); pts.push(p.x, p.y, run + s); }
    run += len;
  }
  const x0 = g.l - PAD, y0 = -737 - PAD, w = Math.ceil((g.r - g.l + PAD * 2) / G), h = Math.ceil((747 + PAD * 2) / G), N = w * h;
  // いちばん近い輪郭の点を、となりから順に伝えていく
  const near = new Int32Array(N).fill(-1), far = new Float32Array(N).fill(1e12);
  const offer = (o: number, i: number, j: number, k: number) => {
    if (k < 0) return;
    const e = (pts[k] - x0 - i * G) ** 2 + (pts[k + 1] - y0 - j * G) ** 2;
    if (e < far[o]) { far[o] = e; near[o] = k; }
  };
  for (let k = 0; k < pts.length; k += 3) { const i = Math.round((pts[k] - x0) / G), j = Math.round((pts[k + 1] - y0) / G); offer(j * w + i, i, j, k); }
  for (let pass = 0; pass < 4; pass++) {
    const down = pass % 2 === 0, a = down ? -1 : 1;
    for (let v = 1; v < h - 1; v++) {
      const j = down ? v : h - 1 - v;
      for (const d of [-1, 1]) for (let q = 1; q < w - 1; q++) {
        const i = d < 0 ? q : w - 1 - q, o = j * w + i;
        offer(o, i, j, near[o + d]); offer(o, i, j, near[o + a * w]); offer(o, i, j, near[o + a * w + 1]); offer(o, i, j, near[o + a * w - 1]);
      }
    }
  }
  const c = document.createElement('canvas').getContext('2d')!;
  const dist = new Float32Array(N).fill(-60), u = new Float32Array(N), q = new Float32Array(N);
  for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
    const o = j * w + i;
    dist[o] = (c.isPointInPath(path, x0 + i * G, y0 + j * G) ? 1 : -1) * Math.sqrt(far[o]) + FAT;
    if (dist[o] > 0) u[o] = dist[o] * 55;
  }
  // 中から同じ力で押すと、切り口が丸くふくらむ（Δu = -1）
  for (let it = 0; it < 240; it++) for (let j = 1; j < h - 1; j++) for (let i = 1 + ((j + it) & 1); i < w - 1; i += 2) {
    const o = j * w + i;
    if (dist[o] > 0) u[o] += 1.86 * ((u[o - 1] + u[o + 1] + u[o - w] + u[o + w] + G * G) / 4 - u[o]);
  }
  // ふちの、ぬい目のしわ
  for (let o = 0; o < N; o++) if (dist[o] > 0) {
    const s = pts[near[o] + 2], f = s / 15 + 1.7 * Math.sin(s / 71) + 1.3 * Math.sin(s / 37);
    const r = (0.5 + 0.5 * Math.cos(f)) ** 2 * (0.55 + 0.45 * Math.sin(s / 53 + 1)), long = 17 + 9 * Math.sin(s / 29);
    q[o] = 2 * u[o] * (1 - 0.5 * r * Math.exp(-dist[o] / long) * Math.max(0, 1 - dist[o] / 44));
  }
  for (let k = 0; k < 5; k++) {
    const p = q.slice();
    for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
      const o = j * w + i;
      if (dist[o] > 0) q[o] = (4 * p[o] + 2 * (p[o - 1] + p[o + 1] + p[o - w] + p[o + w]) + p[o - w - 1] + p[o - w + 1] + p[o + w - 1] + p[o + w + 1]) / 16;
    }
  }
  const data = new Float32Array(N * 4);
  for (let o = 0; o < N; o++) data[o * 4 + 3] = Math.max(dist[o], -60); // 範囲の外（-60）との段差で、端に線が出ないように
  for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
    const o = j * w + i;
    data[o * 4] = (q[o + 1] - q[o - 1]) / (2 * G); data[o * 4 + 1] = (q[o + w] - q[o - w]) / (2 * G); data[o * 4 + 2] = q[o];
  }
  const made = { x0, y0, w, h, data };
  puffs.set(n, made);
  return made;
}

const VERT = `#version 300 es
in vec2 a; out vec2 p; void main(){ p=a*.5+.5; gl_Position=vec4(a,0,1); }`;
const HEAD = `#version 300 es
precision highp float; in vec2 p; out vec4 o;
uniform sampler2D t0,t1,ph; uniform float T,inf,zoom,flatc; uniform vec2 R; uniform vec4 box[2],mv[2]; uniform vec2 tilt[2]; uniform float pop[2]; uniform vec4 fl[${MAX}]; uniform float gone[${MAX}];
float hash(vec2 v){ return fract(sin(dot(v,vec2(127.1,311.7)))*43758.5453); }
float ns(vec2 v){ vec2 i=floor(v),f=fract(v); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
// 数字kの、その場所のふくらみ。loc は数字の中の場所
vec4 at(int k,vec2 q,out vec2 loc){
  float b=pop[k]; loc=vec2(0); if(b>=1.) return vec4(0,0,0,-60);
  vec2 v=q-box[k].xy-box[k].zw*.5-mv[k].xy; v/=1.+b*.55; // 割れると、破片になって広がりながら消える
  if(b>0.){ vec2 g=v/(17.*zoom); g+=vec2(ns(g*1.3),ns(g*1.3+7.))*1.6; vec2 id=floor(g), f=fract(g)-.5; if(hash(id)<b*1.15||max(abs(f.x),abs(f.y))>.5-b*.42) return vec4(0,0,0,-60); } float s=sin(-mv[k].z),c=cos(-mv[k].z); v=mat2(c,s,-s,c)*v; v/=cos(tilt[k])*mv[k].w; loc=v;
  vec2 u=v/box[k].zw+.5; if(u.x<0.||u.x>1.||u.y<0.||u.y>1.) return vec4(0,0,0,-60);
  return k==0?textureLod(t0,u,0.):textureLod(t1,u,0.); }
`;
/** 風船に映るもの */
const ENV = `
vec3 env(vec3 r){ // 白い部屋と、ふたりの写真の色
  float y=r.y, g=mix(.5,1.,smoothstep(-.1,.5,y));
  g=mix(g,.1,smoothstep(.1,-.08,y)*smoothstep(-.62,-.3,y));
  g=mix(g,.92,smoothstep(-.6,-.88,y));
  g=mix(g,.24,smoothstep(.52,.6,y)*smoothstep(.76,.66,y)*.75);
  vec3 c=texture(ph,r.xy*vec2(.47,-.47)+.5).rgb; c=max(mix(vec3(dot(c,vec3(.33))),c,1.5),0.);
  float b=smoothstep(.13,.08,abs(r.x+.42))*smoothstep(.2,.3,y)*smoothstep(.95,.85,y)*smoothstep(-.5,0.,r.z);
  return mix(vec3(g),c*(.4+g*1.05),.5)+b*.9; }`;
const BALLOON = `${HEAD}${ENV}
// 1つずつ描く（shade=1 は影、0 は風船）。どれも t0 と box[0] などの0番目を使う
uniform float shade;
void main(){
  vec2 q=vec2(p.x,1.-p.y)*R, loc;
  if(shade>.5){ float sh=0.; for(int i=0;i<5;i++){ float e=float(i-2); sh+=smoothstep(-34.,30.,at(0,q-vec2(e*3.,14.+abs(e)*2.)*inf*zoom,loc).w)*.05*inf; }
    o=vec4(0,0,0,sh*.62*smoothstep(R.y,R.y-12.,q.y)); return; }
  vec4 h=at(0,q,loc); float w=fwidth(h.w)+.6, al=smoothstep(-w,w,h.w-${FAT}.*(1.-inf)-1.); if(al<=0.) discard;
  vec3 n=normalize(vec3(-h.x*.5,h.y*.5,sqrt(max(h.z,0.))+3.));
  vec2 g=loc/zoom*.055; n.xy+=(vec2(ns(g+3.),ns(g+9.))-.5)*.16; // うすい膜のゆがみ
  n=normalize(n); vec2 a=tilt[0]*1.5;
  n.xz=mat2(cos(a.x),-sin(a.x),sin(a.x),cos(a.x))*n.xz; n.yz=mat2(cos(a.y),-sin(a.y),sin(a.y),cos(a.y))*n.yz;
  vec3 m=env(2.*n.z*n-vec3(0,0,1))*mix(.72,1.,smoothstep(0.,16.,h.w));
  m=min(mix(vec3(flatc),m,smoothstep(.05,.7,inf)),1.); o=vec4(m*al,al); }`;
const WAX = `${HEAD}
uniform float K,dim;
void main(){
  vec2 q=vec2(p.x,1.-p.y)*R, loc; vec3 col=vec3(0); float A=0.;
  for(int k=0;k<2;k++){
    vec4 h=at(k,q,loc); float w=fwidth(h.w)+.6, al=smoothstep(-w,w,h.w-13.); if(al<=0.) continue;
    float tall=sqrt(max(h.z,0.)), z=tall*K; vec3 n=normalize(vec3(-h.x*.5,-h.y*.5,tall+6.)), L=vec3(0);
    for(int i=0;i<${MAX};i++){ float e=fl[i].z; if(e<=0.) continue;
      float fk=.86+.14*sin(T*11.+float(i)*4.)*ns(vec2(T*4.,float(i)));
      vec3 v=vec3(fl[i].xy+vec2(0.,-14.),26.)-vec3(q,z); float r=length(v); v/=r;
      float di=max(dot(n,v)*.75+.25,0.)/(1.+r*r/2300.), ss=exp(-length((q-fl[i].xy)*vec2(1.,.72))/19.);
      L+=e*fk*(vec3(.030,.017,.010)*(.5+.5*n.z)+vec3(1.,.62,.32)*di*.62+vec3(1.,.44,.13)*ss*.95); }
    // 火がなくても、形はうっすら見える
    vec3 c=vec3(.085,.07,.065)*(.45+.55*max(dot(n,normalize(vec3(-.4,-.7,.6))),0.))+L*dim;
    col=mix(col,min(c*vec3(1.,.97,.93),1.),al); A=max(A,al); }
  for(int i=0;i<${MAX};i++){
    float e=fl[i].z; vec2 g=q-fl[i].xy; if(fl[i].x<0.) continue;
    if(e>0.) col+=e*(1.-A*.8)*vec3(1.,.42,.12)*.085*dim*exp(-length(g+vec2(0.,14.))/52.);
    float wk=smoothstep(1.3,.5,abs(g.x))*smoothstep(-9.,-8.,g.y)*smoothstep(4.,2.,g.y);
    col=mix(col,vec3(.05,.03,.02)+e*vec3(.5,.16,.03)*smoothstep(-3.,-9.,g.y),wk); A=max(A,wk);
    if(e>0.){
      float y=(-g.y-3.)/(32.*(.35+.65*e)*(.92+.16*ns(vec2(T*5.,float(i)*7.))));
      float bend=(ns(vec2(T*2.3+float(i)*9.,y*1.2-T*2.))-.5)*9.*y+fl[i].w*y*y*26.;
      float wd=6.2*sqrt(max(y+.04,0.))*pow(max(1.-y,0.),.72)*1.55, k=smoothstep(wd,wd*.25,abs(g.x-bend))*step(-.04,y)*step(y,1.);
      vec3 c=mix(vec3(1.,.4,.07),vec3(1.,.86,.52),smoothstep(.1,.8,k)); c=mix(c,vec3(.25,.4,1.)*.7,smoothstep(.2,0.,y)*.75); c=mix(c,vec3(1.,.97,.86),smoothstep(.55,1.,k)*smoothstep(.12,.35,y));
      float f=smoothstep(0.,.35,k)*min(1.,e*2.); col=mix(col,min(c*1.05,1.),f); A=max(A,f); }
    float s=gone[i];
    if(s>0.&&s<3.){ // 消えたあとの煙
      float y=-g.y-6., x=(ns(vec2(y*.022-T*.5,float(i)*5.))-.5)*46.*smoothstep(0.,110.,y)+fl[i].w*y*.12, wd=1.6+y*.055;
      col+=vec3(.5,.48,.47)*exp(-pow((g.x-x)/wd,2.))*smoothstep(0.,8.,y)*smoothstep(s*75.,s*75.-50.,y)*smoothstep(3.,.8,s)*.34*exp(-max(y,0.)/110.); } }
  col*=smoothstep(0.,16.,q.y)*smoothstep(R.y,R.y-24.,q.y);
  o=vec4(min(col,1.),A*smoothstep(0.,10.,q.y)); }`;

/** 写真を小さくして並べた絵。風船に映すだけなので、ぼけていてよい */
function mirror(images: HTMLImageElement[], color: string) {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const x = c.getContext('2d')!, soft = x.createLinearGradient(0, 0, 32, 32);
  soft.addColorStop(0, '#fff'); soft.addColorStop(1, color);
  x.fillStyle = soft;
  x.fillRect(0, 0, 32, 32);
  images.forEach((im, i) => {
    const s = document.createElement('canvas'), sx = s.getContext('2d')!;
    s.width = s.height = 32;
    // 下のほうは暗い地面が多いので、上の7割を映す
    sx.drawImage(im, 0, 0, im.naturalWidth, im.naturalHeight * 0.7, 0, 0, 32, 32);
    if (i) { const g = sx.createLinearGradient(10, 0, 22, 0); g.addColorStop(0, 'transparent'); g.addColorStop(1, '#000'); sx.globalCompositeOperation = 'destination-in'; sx.fillStyle = g; sx.fillRect(0, 0, 32, 32); }
    x.drawImage(s, 0, 0);
  });
  return c;
}
const load = (src: string) => new Promise<HTMLImageElement | null>((ok) => {
  const im = new window.Image();
  im.crossOrigin = 'anonymous'; // 写真は別の場所（Supabase）にある
  im.onload = () => ok(im);
  im.onerror = () => ok(null);
  im.src = src;
});

/** 割れた場所。x,y=押した所（数字の枠の中、BOX を横幅とした単位で）、sway=風船のずれ */
export type Tear = Pick<Parameters<Foil['go']>[0], 'x' | 'y' | 'sway'>;
/** 膜だけを、別の板に描く用意をする（スマホアプリ版） */
export async function birthdayFoil(layout: Layout, photos: string[], color: string, onEnd: () => void) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  const ims = (await Promise.all(photos.slice(0, 2).map(load))).filter((x) => !!x);
  return makeFoil({ layout, puffs: layout.items.map((it) => puffOf(it.n)), cell: G, top: TOP, env: ENV, photo: mirror(ims, color), width: BOX, onEnd });
}

export type Drawing = { set: (s: Scene) => void; /** 風船を割る。x,y=割った場所（数字の枠の横幅を1とした割合） */ pop: (x: number, y: number) => void; /** 別の板に膜が出たので、こちらの風船を消す */ hide: () => void; stop: () => void };
/** 細かくなる割れ方で、片方が割れてから、もう片方も割れて、破片が消えるまで（秒） */
export const POP = 0.75;

/** canvas に描きはじめる。最初の1枚が描けたら onReady。描けないスマホでは null（ふつうの数字のままにする） */
export function drawBirthday(canvas: HTMLCanvasElement, { kind, layout, photos, color, flat = 0.067, foil: real = false, tear, onReady }: { kind: Kind; layout: Layout; photos: string[]; color: string; /** ふくらむ前の数字の明るさ（黒0〜白1） */ flat?: number; /** 膜が裂けて落ちる割れ方にする（画面全体に描けるときだけ） */ foil?: boolean; /** 膜を別の板（FoilDom.tsx）に描かせるとき、割れた場所をそこへ知らせる。用意ができていなければ空 */ tear?: () => ((at: Tear) => void) | undefined; onReady: () => void }, first: Scene): Drawing | null {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return null;
  gl.getExtension('OES_texture_float_linear');
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const { W, items } = layout, size = kind === 'candle' ? CANDLE : 1, K = (BOX / W) * size, high = (BOX * H) / W + UP + DOWN, wide = BOX + SIDE * 2;
  const shape = items.map((it) => puffOf(it.n)), ink = Math.max(...items.map((it) => it.x + (it.n === 10 ? DOT : DIGITS[it.n]).r));
  // 数字の左上（文字の座標の0,0）が、描く範囲のどこに来るか
  const shift = items.map((it) => SIDE + (BOX * (1 - size) * ink) / W / 2 + it.x * K);
  const base = UP + (BOX * TOP) / W;

  const pr = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, kind === 'balloon' ? BALLOON : WAX]] as const) {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src); gl.compileShader(sh); gl.attachShader(pr, sh);
  }
  gl.bindAttribLocation(pr, 0, 'a');
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(pr)); return null; }
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const u = (n: string) => gl.getUniformLocation(pr, n);
  const tex = (unit: number, name: string) => {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.uniform1i(u(name), unit);
    return t;
  };
  const skins = shape.map((s, i) => { const t = tex(kind === 'candle' ? i : 0, `t${kind === 'candle' ? i : 0}`); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, s.w, s.h, 0, gl.RGBA, gl.FLOAT, s.data); return t; });
  gl.uniform2f(u('R'), wide, high);
  if (kind === 'candle') gl.uniform4fv(u('mv'), [0, 0, 0, 1, 0, 0, 0, 1]);
  gl.uniform1f(u('K'), K);
  const zoom = Math.min(1, K / 0.317); // 「今日」の数字を1とした大きさ。揺れや影もこれに合わせる
  gl.uniform1f(u('zoom'), zoom);
  gl.uniform1f(u('flatc'), flat);
  const boxes = shape.map((s, i) => [shift[i] + s.x0 * K, base + s.y0 * K, s.w * G * K, s.h * G * K]);
  gl.uniform4fv(u('box'), boxes.slice(0, 2).flat());
  let shown: HTMLCanvasElement;
  const reflect = (ims: HTMLImageElement[]) => { shown = mirror(ims, color); gl.activeTexture(gl.TEXTURE2); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, shown); };
  if (kind === 'balloon') { tex(2, 'ph'); reflect([]); }

  // ---------- 風船の動き ----------
  const body = items.map((_, i) => ({ i, x: 0, y: 0, vx: 0, vy: 0, r: 0, vr: 0, tx: 0, ty: 0, wx: 0, wy: 0, k: 1 }));
  // 次に割れる膜。風船が出てから、手があいたときに作っておく
  let skin: Foil | null = null, torn = false, held = false, later: ReturnType<typeof setTimeout> | undefined;
  const weave = () => { clearTimeout(later); skin ??= makeFoil({ layout, puffs: shape, cell: G, top: TOP, env: ENV, photo: shown, width: BOX, onEnd: () => {} }); return skin; };
  const prepare = () => { if (!real || calm || kind !== 'balloon') return; clearTimeout(later); skin?.drop(); skin = null; later = setTimeout(weave, 700); };
  let hit = -1, hitAt = 0, from = 0; // 割った風船と時刻、ふくらみはじめた時刻
  const balloon = (now: number, dt: number) => {
    if (hit >= 0 && now > hitAt + POP + 0.7) { hit = -1; from = now; if (torn) { torn = false; canvas.style.visibility = ''; prepare(); } } // 少ししたら、また新しくふくらむ
    const t = now - from, burst = (i: number) => (hit < 0 || held ? 0 : Math.max(0, Math.min(1, (now - hitAt - Math.abs(i - hit) * Math.min(0.24, 0.32 / items.length)) / 0.42)));
    const e = Math.max(0, t - 0.5), inf = calm ? 1 : Math.max(0, 1 - Math.exp(-3.2 * e) * Math.cos(6 * e)), f = calm ? 0 : Math.min(1, e / 2);
    if (!held) for (const b of body) {
      b.vx += ((Math.sin(t * 0.9 + b.i * 2) * 3 * f - b.x) * 26 - b.vx * 2.6) * dt; b.vy += (((Math.sin(t * 1.25 + b.i * 1.7) * 5 - 1) * f - b.y) * 26 - b.vy * 2.6) * dt;
      b.x += b.vx * dt; b.y += b.vy * dt;
      b.vr += ((Math.sin(t * 0.8 + b.i) * 0.025 * f - b.r) * 22 - b.vr * 2.2 + b.vx * 0.02) * dt; b.r += b.vr * dt;
      b.wx += ((Math.sin(t * 0.7 + b.i * 2.4) * 0.16 * f - b.tx) * 20 - b.wx * 2.4 + b.vx * 0.05) * dt; b.tx += b.wx * dt;
      b.wy += ((Math.cos(t * 0.6 + b.i) * 0.1 * f - b.ty) * 20 - b.wy * 2.4 + b.vy * 0.05) * dt; b.ty += b.wy * dt;
      b.k = 1 - 0.03 * Math.min(1, inf);
    }
    gl.uniform1f(u('inf'), inf);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.SCISSOR_TEST);
    const r = canvas.width / wide, edge = 46 * zoom;
    for (const shade of [1, 0]) body.forEach((b, i) => {
      const [x, y, w, h] = boxes[i], grow = burst(i) * 0.3;
      if (burst(i) >= 1) return;
      gl.scissor(Math.floor((x + b.x * zoom - edge - w * grow) * r), Math.floor((high - y - b.y * zoom - h * (1 + grow) - edge) * r), Math.ceil((w * (1 + 2 * grow) + edge * 2) * r), Math.ceil((h * (1 + 2 * grow) + edge * 2) * r));
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, skins[i]);
      gl.uniform4fv(u('box'), boxes[i]);
      gl.uniform4f(u('mv'), b.x * zoom, b.y * zoom, b.r, b.k);
      gl.uniform2f(u('tilt'), b.tx, b.ty);
      gl.uniform1f(u('pop'), burst(i));
      gl.uniform1f(u('shade'), shade);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    });
    gl.disable(gl.SCISSOR_TEST);
  };

  // ---------- ろうそくの火 ----------
  /** 火を立てられる場所: 数字の上のふちの、高くてなだらかな所を左から */
  const rim = kind === 'candle' ? shape.flatMap((s, k) => {
    const all: { x: number; y: number }[] = [];
    for (let i = 0; i < s.w; i++) for (let j = 0; j < s.h; j++) if (s.data[(j * s.w + i) * 4 + 3] > 14) { all.push({ x: shift[k] + (s.x0 + i * G) * K, y: base + (s.y0 + j * G) * K + 1 }); break; }
    const top = Math.min(...all.map((p) => p.y)), ok = all.filter((p) => p.y < top + 26), cut = Math.min(8, Math.floor(ok.length / 5));
    return ok.slice(cut, ok.length - cut);
  }) : [];
  type Flame = { x: number; y: number; on: number; want: boolean; at: number; w: number; gone: number };
  const flames: Flame[] = [];
  let wind = 0, out = first.out;
  const spots = (n: number) => Array.from({ length: n }, (_, i) => rim[Math.floor(((i + (n % 2 ? 0.35 : 0.5)) / n) * rim.length)]);
  const candle = (t: number, dt: number) => {
    const n = Math.min(MAX, now.lit);
    if (n !== flames.length) {
      const start = flames.length;
      flames.length = Math.min(start, n);
      // 最初は1つずつ順番に、あとから書いた人の火は少し待ってからともる
      for (let i = start; i < n; i++) flames.push({ x: -1, y: 0, on: 0, want: false, at: now.out ? 0 : t + (start ? 0.6 : 0.4) + (i - start) * 0.24, w: 0, gone: 0 });
    }
    if (now.out !== out) {
      out = now.out;
      if (out) wind = 1.6;
      flames.forEach((f, i) => { f.at = t + 0.15 + i * (out ? 0.1 : 0.24); });
    }
    wind = Math.max(wind * Math.exp(-2.4 * dt), (now.wind ?? 0) * 1.3);
    spots(n).forEach((s, i) => {
      const f = flames[i], k = f.x < 0 || calm ? 1 : Math.min(1, dt * 5);
      f.x += (s.x - f.x) * k; f.y += (s.y - f.y) * k;
      if (f.at && t >= f.at) { f.at = 0; f.want = !now.out; f.gone = now.out && f.on > 0.05 ? 0.01 : 0; }
      if (calm) f.want = !now.out;
      f.on = calm ? Number(f.want) : f.on + (Number(f.want) - f.on) * Math.min(1, dt * (f.want ? 5 : 16));
      if (!f.want && f.on < 0.02) f.on = 0;
      if (f.gone) f.gone += dt;
      f.w += (wind - f.w) * Math.min(1, dt * 9);
    });
    const at = Array.from({ length: MAX }, (_, i) => flames[i]);
    gl.uniform4fv(u('fl'), at.flatMap((f) => (f ? [f.x, f.y, f.on, f.w] : [-1, 0, 0, 0])));
    gl.uniform1fv(u('gone'), at.map((f) => (calm ? 0 : f?.gone ?? 0)));
    gl.uniform1f(u('dim'), Math.min(1, 8 / Math.max(1, flames.reduce((s, f) => s + f.on, 0))));
  };

  // ---------- 1コマずつ ----------
  let now = first, t = 0, last = 0, raf = 0, ready = false, seen = true, dead = false;
  const frame = (ms: number) => {
    raf = 0;
    if (dead || gl.isContextLost()) return;
    const dt = now.active && last ? Math.min(0.033, (ms - last) / 1000) : 0;
    last = now.active ? ms : 0;
    t += dt;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform1f(u('T'), t % 600);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (kind === 'balloon') balloon(t, dt); else { candle(t, dt); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    if (!ready) { ready = true; onReady(); prepare(); }
    if (now.active && seen && !(calm && t > 1 && hit < 0)) raf = requestAnimationFrame(frame);
  };
  const go = () => { if (!raf && !dead) { last = 0; raf = requestAnimationFrame(frame); } };
  const fit = () => {
    const r = Math.min(2, window.devicePixelRatio || 1), w = Math.round(canvas.clientWidth * r), h = Math.round(canvas.clientHeight * r);
    if (w && h && (canvas.width !== w || canvas.height !== h)) { canvas.width = w; canvas.height = h; go(); }
  };
  const grow = new ResizeObserver(fit), watch = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) go(); });
  grow.observe(canvas); watch.observe(canvas);
  fit(); go();
  if (kind === 'balloon') Promise.all(photos.slice(0, 2).map(load)).then((ims) => { const ok = ims.filter((x) => !!x); if (!dead && ok.length) { reflect(ok); if (ready && !torn) prepare(); go(); } });

  const sway = () => body.map((b) => ({ x: b.x * zoom, y: b.y * zoom, k: b.k }));
  const hide = () => { if (held) { held = false; canvas.style.visibility = 'hidden'; } };
  return {
    set: (s) => { now = s; if (calm) t = Math.min(t, 0.5); go(); },
    pop: (x, y) => {
      if (hit >= 0) return;
      const gap = boxes.map((b) => Math.abs(b[0] + b[2] / 2 - SIDE - x * BOX));
      hit = gap.indexOf(Math.min(...gap)); hitAt = t;
      const film = real && !calm && ready ? weave() : null;
      if (film) {
        const r = canvas.getBoundingClientRect(), unit = r.width / wide;
        film.go({ left: r.left + SIDE * unit, top: r.top + UP * unit, unit, x: x * BOX, y: y * BOX, sway: sway() });
        skin = null; torn = true; canvas.style.visibility = 'hidden';
      }
      const far = calm || !ready ? undefined : tear?.();
      if (far) { torn = held = true; far({ x: x * BOX, y: y * BOX, sway: sway() }); setTimeout(hide, 350); } // 知らせが来なくても、いつまでも残さない
      go();
    },
    hide,
    stop: () => { dead = true; clearTimeout(later); skin?.drop(); cancelAnimationFrame(raf); grow.disconnect(); watch.disconnect(); gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}
