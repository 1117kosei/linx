import type { Layout, Puff } from './birthdayGL';

/**
 * 割れたアルミ風船の膜。たくさんの点と糸でできた布として動かす。何枚かに裂け、中の空気におされて、しわになりながら落ちる。
 * 画面のいちばん手前に、全体をおおう canvas を置いて描く。スマホアプリ版は、アプリ全体に重ねた透明な小さなブラウザ（FoilDom.tsx）の中で描く。
 * 場所の単位は、数字の枠の横幅を350としたもの
 */
export type Foil = {
  /** 割る。left,top=数字の枠の左上（画面の px）、unit=1単位が何 px か、x,y=押した所（枠の中、単位で）、sway=今の風船のずれ */
  go: (at: { left: number; top: number; unit: number; x: number; y: number; sway: { x: number; y: number; k: number }[] }) => void;
  /** 使わずに捨てる。割れている途中なら、終わってから消える */ drop: () => void;
};
/** ふくらみきって割れるまで、膜が全部消えるまで（秒） */
export const SWELL = 0.05, END = 0.62;
const DT = 1 / 120, FLECKS = 60;

const VERT = `#version 300 es
in vec3 a,n; in vec4 m; in float e; uniform vec4 org; uniform vec2 R; uniform float F; out vec3 vn; out vec4 vm; out float ve;
void main(){ vec2 c=vec2(175.,190.), q=org.xy+org.z*(c+(a.xy-c)*(900./(900.-min(a.z,700.)*F))); vn=n; vm=m; ve=e; gl_Position=vec4(q.x/R.x*2.-1.,1.-q.y/R.y*2.,-clamp(a.z/1200.,-1.,1.),1.); }`;
const frag = (env: string) => `#version 300 es
precision highp float; in vec3 vn; in vec4 vm; in float ve; out vec4 o; uniform sampler2D ph; uniform float fade;
float hash(vec2 v){ return fract(sin(dot(v,vec2(127.1,311.7)))*43758.5453); }
float ns(vec2 v){ vec2 i=floor(v),f=fract(v); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
${env}
// 折れ目: 平らな面が、ふちで急に向きを変える
vec2 crease(vec2 v){ vec2 i=floor(v),f=fract(v),r1=vec2(0),r2=vec2(0); float d1=9.,d2=9.;
  for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ vec2 g=vec2(x,y),c=i+g,p=g+vec2(hash(c),hash(c+9.))-f,t=vec2(hash(c+3.),hash(c+5.))-.5; float d=dot(p,p); if(d<d1){d2=d1;r2=r1;d1=d;r1=t;}else if(d<d2){d2=d;r2=t;} }
  return mix((r1+r2)*.5,r1,smoothstep(0.,.16,sqrt(d2)-sqrt(d1))); }
void main(){
  if(ve<0.||vm.w<1.) discard; // 裂け目と輪郭は、なめらかな線で切る
  vec3 n=normalize(vn); n.y=-n.y; if(n.z<0.) n=-n;
  float c=vm.z; vec2 l=vm.xy+vec2(ns(vm.xy*.06),ns(vm.xy*.06+7.))*9.;
  n.xy+=(vec2(ns(vm.xy*.055+3.),ns(vm.xy*.055+9.))-.5)*.16+c*(crease(l*vec2(.024,.036))*.62+crease(l.yx*.07+4.)*.2);
  n=normalize(n); vec3 m=env(2.*n.z*n-vec3(0,0,1))*mix(.72,1.,max(c,smoothstep(0.,16.,vm.w)));
  if(!gl_FrontFacing) m=mix(vec3(dot(m,vec3(.33))),m,.2)*.74+.22; // うら側は銀色
  o=vec4(min(m,1.),1.)*fade; }`;

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** 裂け方は作るたびに変わる。形の計算に少しかかるので、割る前に作っておく。描けないスマホでは null */
export function makeFoil({ layout, puffs, cell, top, env, photo, width, onEnd }: {
  layout: Layout; /** 数字ごとの、ふくらみ */ puffs: Puff[]; /** ふくらみのマス目の大きさ */ cell: number; /** 文字の座標で、枠の上から基準の線まで */ top: number;
  /** 映りこみの計算と、映す写真 */ env: string; photo: HTMLCanvasElement; /** 枠の横幅（単位） */ width: number; onEnd: () => void;
}): Foil | null {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true });
  if (!gl) return null;
  const free = () => gl.getExtension('WEBGL_lose_context')?.loseContext();
  const pr = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag(env)]] as const) {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src); gl.compileShader(sh); gl.attachShader(pr, sh);
  }
  ['a', 'n', 'm', 'e'].forEach((x, i) => gl.bindAttribLocation(pr, i, x));
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(pr)); free(); return null; }
  gl.useProgram(pr);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, photo);
  gl.enable(gl.DEPTH_TEST);

  // ---------- 形: 数字1つにつき、表と裏の膜を、大きめの細長い数枚に分ける ----------
  const K = width / layout.W, zoom = Math.min(1, K / 0.317), step = Math.round(6 / zoom); // 点の間はどの大きさの数字でも6くらい
  const waves = Array.from({ length: 6 }, () => rnd(0, 6.3));
  /** 裂け目のギザギザ */
  const rip = (x: number, y: number) => Math.sin(x * 0.11 + waves[0] + Math.sin(y * 0.07 + waves[1]) * 1.6) + Math.sin(y * 0.13 + waves[2] + Math.sin(x * 0.09 + waves[3]) * 1.4) + 0.8 * Math.sin((x + y) * 0.31 + waves[4]) + 0.7 * Math.sin((x - y) * 0.37 + waves[5]);
  type Piece = { digit: number; push: number[]; wind: number };
  const P: number[] = [], N: number[] = [], M: number[] = [], E: number[] = [], tris: number[] = [], links: number[] = [], of: Piece[] = [], mids: number[][] = [];
  layout.items.forEach((it, digit) => {
    const { w, h, x0, y0, data: D } = puffs[digit], at = (i: number, j: number) => (Math.min(h - 1, Math.max(0, j)) * w + Math.min(w - 1, Math.max(0, i))) * 4;
    const px = (i: number) => (it.x + x0 + i * cell) * K, py = (j: number) => (top + y0 + j * cell) * K;
    const cols = Math.floor(w / step), rows = Math.floor(h / step), inside = (i: number, j: number) => D[at(i * step, j * step) + 3] > 0;
    mids.push([px(w / 2), py(h / 2)]);
    const spots: number[][] = [];
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) if (inside(i, j)) spots.push([px(i * step), py(j * step)]);
    if (!spots.length) return;
    const many = Math.max(1, Math.min(5, Math.round(spots.length / 60)));
    for (const face of [1, -1]) {
      const seeds = Array.from({ length: face > 0 ? many : Math.ceil(many * 0.6) }, () => {
        const [x, y] = spots[Math.floor(Math.random() * spots.length)], q = rnd(0, 3.14);
        return { x, y, c: Math.cos(q), s: Math.sin(q), piece: { digit, push: [rnd(-170, 170), rnd(-210, 105), rnd(78, 260) * face], wind: rnd(0, 6.3) } as Piece };
      });
      const far = (x: number, y: number) => seeds.map((q, k) => { const dx = x - q.x, dy = y - q.y; return Math.hypot((dx * q.c + dy * q.s) * 0.6, (dy * q.c - dx * q.s) * 1.35) + rip(x / zoom + k * 31, y / zoom - k * 17) * 2.6 * zoom; });
      const made = new Map<string, number>();
      const vert = (i: number, j: number, k: number) => {
        const key = `${i},${j},${k}`, had = made.get(key);
        if (had !== undefined) return had;
        let gx = i * step, gy = j * step;
        const d = D[at(gx, gy) + 3], x = px(gx), y = py(gy), all = far(x, y);
        if (d <= 0) { // 外の点の向きは、いちばん近い輪郭のもの
          const ax = D[at(gx + 1, gy) + 3] - D[at(gx - 1, gy) + 3], ay = D[at(gx, gy + 1) + 3] - D[at(gx, gy - 1) + 3], l = Math.hypot(ax, ay) || 1;
          gx += (ax / l) * (1 - d) / cell; gy += (ay / l) * (1 - d) / cell;
        }
        const o = at(Math.round(gx), Math.round(gy)), tall = Math.sqrt(Math.max(0, D[o + 2])), nx = -D[o] * 0.5, ny = -D[o + 1] * 0.5, nz = tall + 3, l = Math.hypot(nx, ny, nz), id = of.length;
        P.push(x, y, d > 0 ? tall * K * face : 0); N.push(nx / l, ny / l, (nz / l) * face);
        M.push(x / zoom, y / zoom, 0, d); E.push(Math.min(60, ...all.filter((_, q) => q !== k).map((v) => v - all[k]))); // その膜の中ならプラス
        of.push(seeds[k].piece); made.set(key, id);
        return id;
      };
      const seen = new Set<number>(), link = (a: number, b: number) => { const k = Math.min(a, b) * 1e5 + Math.max(a, b); if (!seen.has(k)) { seen.add(k); links.push(a, b, 1); } };
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const c = [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]];
        if (!c.some(([a, b]) => inside(a, b))) continue;
        const near = c.map(([a, b]) => { const d = far(px(a * step), py(b * step)); return d.indexOf(Math.min(...d)); });
        for (const t of (i + j) % 2 ? [[0, 1, 2], [1, 3, 2]] : [[0, 1, 3], [0, 3, 2]]) for (const k of new Set(t.map((q) => near[q]))) {
          const [a, b, d] = t.map((q) => vert(c[q][0], c[q][1], k));
          if (face > 0) tris.push(a, d, b); else tris.push(a, b, d);
          link(a, b); link(b, d); link(d, a);
        }
      }
      // 曲がりにくさ（1つ飛ばしの糸）
      for (const [key, id] of made) { const [i, j, k] = key.split(',').map(Number); for (const o of [made.get(`${i + 2},${j},${k}`), made.get(`${i},${j + 2},${k}`)]) if (o !== undefined) links.push(id, o, 0.4); }
    }
    // いっしょに飛ぶ、細かいかけら
    for (let q = 0; q < FLECKS / layout.items.length; q++) {
      const [x, y] = spots[Math.floor(Math.random() * spots.length)], id = of.length, piece: Piece = { digit, push: [rnd(-420, 420), rnd(-420, 260), rnd(-100, 300)], wind: rnd(0, 6.3) };
      for (let k = 0; k < 3; k++) { const a = k * 2.1 + q, r = rnd(1, 2.4); P.push(x + Math.cos(a) * r, y + Math.sin(a) * r, 2); N.push(0, 0, 1); M.push(x + k * 9, y, 0, 60); E.push(1); of.push(piece); }
      tris.push(id, id + 2, id + 1); links.push(id, id + 1, 1, id + 1, id + 2, 1, id + 2, id, 1);
    }
  });
  const n = of.length, rest = Float32Array.from(P), p = Float32Array.from(P), old = Float32Array.from(P), n0 = Float32Array.from(N), meta = Float32Array.from(M), nor = Float32Array.from(N), flat = new Float32Array(n * 3);
  const L = links.length / 3, la = new Uint32Array(L), lb = new Uint32Array(L), lw = new Float32Array(L), ll = new Float32Array(L);
  for (let k = 0; k < L; k++) { const a = (la[k] = links[k * 3]) * 3, b = (lb[k] = links[k * 3 + 1]) * 3; lw[k] = links[k * 3 + 2]; ll[k] = Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]); }
  /** 今の形の、面の向き */
  const facing = (out: Float32Array) => {
    out.fill(0);
    for (let k = 0; k < tris.length; k += 3) {
      const a = tris[k] * 3, b = tris[k + 1] * 3, c = tris[k + 2] * 3, x1 = p[b] - p[a], y1 = p[b + 1] - p[a + 1], z1 = p[b + 2] - p[a + 2], x2 = p[c] - p[a], y2 = p[c + 1] - p[a + 1], z2 = p[c + 2] - p[a + 2];
      const x = z1 * y2 - y1 * z2, y = x1 * z2 - z1 * x2, z = y1 * x2 - x1 * y2;
      out[a] += x; out[a + 1] += y; out[a + 2] += z; out[b] += x; out[b + 1] += y; out[b + 2] += z; out[c] += x; out[c + 1] += y; out[c + 2] += z;
    }
    for (let v = 0; v < n * 3; v += 3) { const l = Math.hypot(out[v], out[v + 1], out[v + 2]) || 1; out[v] /= l; out[v + 1] /= l; out[v + 2] /= l; }
  };
  facing(flat);
  const mesh = Float32Array.from(flat), when = new Float32Array(n), loose = new Uint8Array(n), from = mids.map((m) => [...m]);
  const buf = [p, nor, meta, Float32Array.from(E)].map((d, i) => {
    const b = gl.createBuffer(), size = [3, 3, 4, 1][i];
    gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, i < 3 ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, 0, 0);
    return b;
  });
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(tris), gl.STATIC_DRAW);

  // ---------- 動き ----------
  let t = 0;
  const force = 1.75 * (0.55 + 0.45 * zoom);
  /** 裂け目がとどいた点を放す。中の空気が外へおす力と、張っていた膜が裂け目から遠くへ縮む力 */
  const release = (i: number) => {
    const o = i * 3, { digit, push } = of[i], ex = rest[o] - from[digit][0], ey = rest[o + 1] - from[digit][1], e = Math.hypot(ex, ey) || 1;
    const each = (1 + 0.14 * Math.sin(rest[o] * 0.05 + rest[o + 1] * 0.037)) * force * DT;
    loose[i] = 1;
    old[o] = p[o] - (n0[o] * 430 + (ex / e) * 330 + (rest[o] - mids[digit][0]) * 4.2 + push[0]) * each;
    old[o + 1] = p[o + 1] - (n0[o + 1] * 430 + (ey / e) * 330 + (rest[o + 1] - mids[digit][1]) * 3.6 + push[1] - 120) * each;
    old[o + 2] = p[o + 2] - (n0[o + 2] * 420 + push[2]) * each;
  };
  const move = () => {
    t += DT;
    const swell = 1 + 0.035 * Math.sin(Math.min(1, t / SWELL) * 1.57);
    for (let i = 0; i < n; i++) {
      const o = i * 3;
      if (!loose[i]) {
        const m = mids[of[i].digit];
        old[o] = p[o] = m[0] + (rest[o] - m[0]) * swell; old[o + 1] = p[o + 1] = m[1] + (rest[o + 1] - m[1]) * swell; old[o + 2] = p[o + 2] = rest[o + 2] * swell;
        if (t < when[i]) continue;
        release(i);
      }
      const x = p[o] - old[o], y = p[o + 1] - old[o + 1], z = p[o + 2] - old[o + 2], a = mesh[o], b = mesh[o + 1], c = mesh[o + 2];
      // 空気: 面に向かって当たる風は強く、面にそって流れる風は弱い（ひらひらする）
      const w = Math.min(1, (t - when[i]) * 9), d = (x * a + y * b + z * c) * (0.014 + 0.026 * w), gust = 420 * w * DT * DT, wind = of[i].wind;
      old[o] = p[o]; old[o + 1] = p[o + 1]; old[o + 2] = p[o + 2];
      p[o] += (x - a * d) * 0.994 + Math.sin(p[o + 1] * 0.021 + t * 7 + wind) * gust; p[o + 1] += (y - b * d) * 0.994 + 5200 * DT * DT; p[o + 2] += (z - c * d) * 0.994 + Math.cos(p[o] * 0.024 + t * 6 + wind) * gust;
    }
    for (let it = 0; it < 5; it++) for (let k = 0; k < L; k++) {
      const wa = loose[la[k]], wb = loose[lb[k]];
      if (!wa && !wb) continue;
      const a = la[k] * 3, b = lb[k] * 3, x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], l = Math.sqrt(x * x + y * y + z * z) || 1;
      const m = ((l - ll[k]) / l) * (lw[k] < 1 ? lw[k] : l > ll[k] ? 1 : 0.55) / (wa + wb);
      if (wa) { p[a] += x * m; p[a + 1] += y * m; p[a + 2] += z * m; }
      if (wb) { p[b] -= x * m; p[b + 1] -= y * m; p[b + 2] -= z * m; }
    }
  };
  const u = (name: string) => gl.getUniformLocation(pr, name), uF = u('F'), uFade = u('fade');
  const paint = () => {
    for (let i = 0; i < n; i++) {
      const o = i * 3, s = Math.max(0, t - when[i]), keep = Math.exp(-s * 14); // 割れた直後は、なめらかな元の向き
      nor[o] = mesh[o] + (n0[o] - flat[o]) * keep; nor[o + 1] = mesh[o + 1] + (n0[o + 1] - flat[o + 1]) * keep; nor[o + 2] = mesh[o + 2] + (n0[o + 2] - flat[o + 2]) * keep;
      meta[i * 4 + 2] = loose[i] ? 1 - Math.exp(-s * 11) : 0;
    }
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform1f(uF, Math.min(1, t / 0.12)); gl.uniform1f(uFade, Math.max(0, Math.min(1, (END - t) / 0.14)));
    [p, nor, meta].forEach((d, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, buf[i]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, d); });
    gl.drawElements(gl.TRIANGLES, tris.length, gl.UNSIGNED_INT, 0);
  };

  let busy = false;
  return {
    go: ({ left, top: y0, unit, x, y, sway }) => {
      busy = true;
      for (let i = 0; i < n; i++) { const o = i * 3, d = of[i].digit, s = sway[d], m = mids[d]; rest[o] = m[0] + (rest[o] - m[0]) * s.k + s.x; rest[o + 1] = m[1] + (rest[o + 1] - m[1]) * s.k + s.y; }
      // 押した数字は指の所から、ほかの数字は上のほうから、いっしょに裂ける
      const hit = mids.reduce((b, m, i) => (Math.abs(m[0] - x) < Math.abs(mids[b][0] - x) ? i : b), 0), size = mids.map(() => 1);
      mids.forEach((m, i) => { from[i] = i === hit ? [x, y] : [m[0] + rnd(-30, 30) * zoom, m[1] - 60 * zoom]; });
      for (let i = 0; i < n; i++) { const d = of[i].digit; when[i] = Math.hypot(rest[i * 3] - from[d][0], rest[i * 3 + 1] - from[d][1]); size[d] = Math.max(size[d], when[i]); }
      for (let i = 0; i < n; i++) when[i] = SWELL + (when[i] / size[of[i].digit]) * 0.035;

      const W = window.innerWidth, H = window.innerHeight, r = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(3.2e6 / (W * H)));
      canvas.width = Math.round(W * r); canvas.height = Math.round(H * r);
      const css = `position:fixed;left:0;top:0;width:${W}px;height:${H}px;pointer-events:none;z-index:2147483000;`;
      canvas.style.cssText = css;
      // 下に落ちる影。小さく写して、ぼかす
      const shade = document.createElement('canvas'), sx = shade.getContext('2d');
      shade.width = Math.ceil(W / 4); shade.height = Math.ceil(H / 4);
      shade.style.cssText = `${css}top:14px;filter:brightness(0) blur(9px);opacity:0`;
      for (const el of [shade, canvas]) { el.setAttribute('aria-hidden', 'true'); document.body.appendChild(el); }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform4f(u('org'), left, y0, unit, 0); gl.uniform2f(u('R'), W, H);
      paint();
      let last = performance.now(), spare = 0;
      const frame = (now: number) => {
        spare = Math.min(spare + Math.max(0, now - last) / 1000, DT * 5); last = now;
        let moved = false;
        while (spare >= DT) { move(); facing(mesh); spare -= DT; moved = true; }
        if (t >= END || gl.isContextLost()) { shade.remove(); canvas.remove(); free(); onEnd(); return; }
        if (moved) { paint(); if (sx) { sx.clearRect(0, 0, shade.width, shade.height); sx.drawImage(canvas, 0, 0, shade.width, shade.height); } shade.style.opacity = String(0.2 * Math.max(0, 1 - Math.max(0, t - 0.25) * 3)); }
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    },
    drop: () => { if (!busy) free(); },
  };
}
