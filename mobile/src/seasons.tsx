import React from 'react';
import { Circle, G, Path, Pattern, Rect } from 'react-native-svg';

/**
 * 「今日」の裏（ネオンの秘密基地）の飾りつけ。イベントの時期だけ特別なものに変わり、ほかの日は PLAIN。
 * 新しいイベントを足すときは SEASONS に1つ書くだけでよい
 */

/** ネオン管の1本。c=光の色、w=太さ、t=置く場所（SVG の transform） */
export type Tube = { d: string; c: string; w?: number; t?: string };
export type Season = {
  id: string;
  /** [月, 日] から [月, 日] まで（両方の日をふくむ。年はまたがない） */
  from?: [number, number]; to?: [number, number];
  /** 日付の左右と、写真の枠の左右の光の色 */
  left: string; right: string;
  /** 撮るボタンの光 */
  button: string;
  /** 壁のいちばん暗い色と、もよう、3つめの明かりの色 */
  wall: string; pattern: (id: string) => React.ReactElement; glow: string;
  /** 日付のうしろの飾り（横390の座標。ヘッダーの上が0） */
  art?: Tube[];
  /** 光る電球（クリスマスだけ） */
  bulbs?: [number, number, string][];
  /** 写真の枠の角につく飾り（まん中が0,0。左上、右上） */
  tops?: [Tube[], Tube[]];
  /** 上からふってくるもの */
  fall?: { n: number; size: number; box: string; spin?: boolean; draw: (i: number) => React.ReactElement };
};

const WHITE = '#FFFFFF', RED = '#FF3B4E', GREEN = '#2DFF84', GOLD = '#FFC94D', PINK = '#FF5CAE', SAKURA = '#FF8FC0', LEAF = '#8DFFB0';

// ---------- 壁 ----------
const brick = (gap: string, a: string, b: string) => (id: string) => (
  <Pattern id={id} width={64} height={40} patternUnits="userSpaceOnUse">
    <Rect width={64} height={40} fill={gap} />
    <Rect x={1} y={1} width={62} height={18} rx={2} fill={a} />
    <Rect x={-31} y={21} width={62} height={18} rx={2} fill={a} />
    <Rect x={33} y={21} width={62} height={18} rx={2} fill={b} />
  </Pattern>
);
const waves = (id: string) => (
  <Pattern id={id} width={48} height={24} patternUnits="userSpaceOnUse">
    <Rect width={48} height={24} fill="#160606" />
    {[[0, 24], [48, 24], [24, 36], [0, 48], [48, 48]].map(([x, y]) => [23, 16, 9].map((r) => <Circle key={`${x},${y},${r}`} cx={x} cy={y} r={r} fill="#160606" stroke="#4A2A12" strokeWidth={1.4} />))}
  </Pattern>
);
const quilt = (id: string) => (
  <Pattern id={id} width={44} height={44} patternUnits="userSpaceOnUse">
    <Rect width={44} height={44} fill="#1D0612" />
    <Path d="M0 0L44 44M44 0L0 44" stroke="#3B0F25" strokeWidth={2} />
    {[[22, 22], [0, 0], [44, 44], [44, 0], [0, 44]].map(([x, y]) => <Circle key={`${x},${y}`} cx={x} cy={y} r={2.4} fill="#5A1838" />)}
  </Pattern>
);
const wood = (id: string) => (
  <Pattern id={id} width={56} height={400} patternUnits="userSpaceOnUse">
    <Rect width={56} height={400} fill="#0F0813" />
    <Rect x={1} width={54} height={400} fill="#1B1122" />
    <Path d="M14 0q8 100 0 200t0 200M36 0q-9 120 2 220t-2 180" stroke="#0F0813" strokeWidth={1.5} fill="none" />
  </Pattern>
);
const night = (id: string) => (
  <Pattern id={id} width={130} height={150} patternUnits="userSpaceOnUse">
    <Rect width={130} height={150} fill="#060A1E" />
    {[[20, 30, 1.1], [88, 16, 0.8], [110, 80, 1.2], [48, 96, 0.8], [72, 136, 1]].map(([x, y, r]) => <Circle key={x} cx={x} cy={y} r={r} fill="#8FA4E8" />)}
  </Pattern>
);

// ---------- 飾りの形 ----------
const at = (x: number, y: number, scale: number, turn: number, tubes: Tube[]): Tube[] =>
  tubes.map((p) => ({ ...p, t: `translate(${x} ${y}) rotate(${turn}) scale(${scale})${p.t ? ` ${p.t}` : ''}` }));
const FIVE = [0, 72, 144, 216, 288];
const PETAL = 'M0 -3C-9 -9 -7 -19 -2.5 -20L0 -17L2.5 -20C7 -19 9 -9 0 -3Z';
const HEART = 'M0 12C-22 -4 -14 -20 -5 -17Q0 -15 0 -9Q0 -15 5 -17C14 -20 22 -4 0 12Z';
const BAT = 'M0 6Q-6 -2 -12 6Q-18 -4 -30 2Q-24 -14 -8 -10L-5 -15L0 -10L5 -15L8 -10Q24 -14 30 2Q18 -4 12 6Q6 -2 0 6Z';
const cherry = (c: string): Tube[] => FIVE.map((a) => ({ d: PETAL, c, w: 2.4, t: `rotate(${a})` }));
const plum = (c: string): Tube[] => [
  ...FIVE.map((a) => ({ d: 'M0 -16.6a6.6 6.6 0 1 0 .1 0', c, w: 2.4, t: `rotate(${a})` })),
  { d: 'M0 0v-4M0 0l4-1M0 0l-4-1M0 0l2 4M0 0l-2 4', c: GOLD, w: 1.6 },
];
const ray = (deg: number, r: number, cx = 0, cy = 0) => { const a = (deg * Math.PI) / 180; return `${(cx + Math.cos(a) * r).toFixed(1)} ${(cy + Math.sin(a) * r).toFixed(1)}`; };
const burst = (R: number, c: string): Tube[] => [{ c, d: Array.from({ length: 12 }, (_, i) => `M${ray(i * 30, R * 0.3)}L${ray(i * 30, R * 0.72)}M${ray(i * 30, R * 0.9)}L${ray(i * 30, R)}`).join('') }];

/** ふだんの日 */
export const PLAIN: Season = {
  id: 'plain', left: '#FF3DB8', right: '#2FD9FF', button: '#B26BFF', wall: '#0C0A14', pattern: brick('#0B0911', '#1B1826', '#211D2E'), glow: '#9B5CFF',
};

/** 誕生日の日は、ろうそくの明かりだけの暗い部屋（イベントの時期でも、こちらが先） */
export const BIRTHDAY: Season = {
  id: 'birthday', left: '#FFA24D', right: '#FF7A3D', button: '#FF8A3D', wall: '#090504', glow: '#FF7A2E',
  pattern: (id) => <Pattern id={id} width={40} height={40} patternUnits="userSpaceOnUse"><Rect width={40} height={40} fill="#090504" /></Pattern>,
};

export const SEASONS: Season[] = [
  {
    id: 'newyear', from: [1, 1], to: [1, 3], left: '#FF4438', right: '#FFC23D', button: '#FF4438', wall: '#160606', pattern: waves, glow: '#FF4438',
    art: [
      { d: 'M55 250A140 140 0 0 1 335 250', c: '#FF4438', w: 4 },
      { d: [-165, -140, -115, -90, -65, -40, -15].map((a) => `M${ray(a, 155, 195, 250)}L${ray(a, 182, 195, 250)}`).join(''), c: '#FFC23D' },
    ],
    tops: [
      [...at(6, 5, 1.1, -10, plum('#FF6A8A')), ...at(-22, -4, 0.75, 20, plum(WHITE))],
      [{ d: 'M-26 14a26 10 0 0 1 52 0a26 9 0 0 1-52 0ZM-17 4a17 9 0 0 1 34 0', c: WHITE }, { d: 'M-7 -12a7 7 0 1 0 14 0a7 7 0 1 0-14 0', c: '#FF9A2E' }, { d: 'M0 -19q5 -8 12 -6q-2 7 -12 6', c: GREEN, w: 2.2 }],
    ],
    fall: { n: 9, size: 8, box: '0 0 8 8', spin: true, draw: (i) => <Rect width={8} height={8} fill={i % 2 ? '#FFC23D' : '#FFE9B0'} /> },
  },
  {
    id: 'valentine', from: [2, 7], to: [2, 14], left: PINK, right: '#FF2E4F', button: PINK, wall: '#1D0612', pattern: quilt, glow: PINK,
    art: [...at(28, 180, 1.5, -18, [{ d: HEART, c: '#FF2E4F', w: 2.2 }]), ...at(362, 92, 1.1, 16, [{ d: HEART, c: PINK }]), ...at(60, 92, 0.8, 10, [{ d: HEART, c: PINK }])],
    tops: [
      [...at(0, 3, 1.4, 14, [{ d: HEART, c: '#FF2E4F', w: 2.2 }]), ...at(-30, -4, 0.8, -10, [{ d: HEART, c: PINK }])],
      at(0, 0, 1.1, 8, [{ d: 'M-20 -8H20V18H-20ZM-20 2H20M0 -8V18', c: PINK }, { d: 'M0 -9Q-18 -26 -18 -13T0 -9Q18 -26 18 -13T0 -9', c: '#FFD0E4' }]),
    ],
    fall: { n: 9, size: 16, box: '-20 -22 40 40', draw: (i) => <Path d={HEART} fill={i % 2 ? PINK : '#FF8FA3'} /> },
  },
  {
    id: 'sakura', from: [3, 20], to: [4, 10], left: SAKURA, right: LEAF, button: SAKURA, wall: '#120A18', pattern: wood, glow: SAKURA,
    art: [
      { d: 'M396 60Q330 68 290 92T180 98M330 72Q318 100 326 120M250 98Q236 84 214 80', c: '#C98A5A' },
      ...([[352, 70, 1], [318, 122, 1.05], [290, 90, 1.1], [236, 98, 0.9], [212, 79, 0.7], [178, 98, 1]] as const).flatMap(([x, y, k], i) => at(x, y, k, i * 25, cherry(SAKURA))),
    ],
    tops: [
      [...at(4, 5, 1.3, -12, cherry(SAKURA)), ...at(-28, -3, 0.8, 14, cherry(WHITE))],
      at(0, 0, 0.95, -8, [{ d: 'M0 -30V32', c: '#E0B080' }, { d: 'M-10 -26a10 8 0 1 0 20 0a10 8 0 1 0-20 0', c: SAKURA }, { d: 'M-10 -7a10 8 0 1 0 20 0a10 8 0 1 0-20 0', c: WHITE }, { d: 'M-10 12a10 8 0 1 0 20 0a10 8 0 1 0-20 0', c: LEAF }]),
    ],
    fall: { n: 14, size: 13, box: '-10 -22 20 22', spin: true, draw: () => <Path d={PETAL} fill="#FFB8D6" /> },
  },
  {
    id: 'summer', from: [7, 20], to: [8, 31], left: '#3FA9FF', right: '#FF8A2E', button: '#3FA9FF', wall: '#060A1E', pattern: night, glow: '#7A5CFF',
    art: [...at(78, 120, 1, 0, burst(62, PINK)), ...at(318, 196, 1, 8, burst(78, '#FFD23D')), ...at(196, 268, 1, 4, burst(40, '#3FFFD0'))],
    tops: [
      at(0, 0, 1, 6, [{ d: 'M-9 -20H9M-9 20H9M-9 -20Q-24 -14 -24 0T-9 20M9 -20Q24 -14 24 0T9 20M-20 -10H20M-23 0H23M-20 10H20', c: '#FF4438' }, { d: 'M0 -20V-30M0 20V30', c: '#FFD23D' }]),
      at(0, 0, 1.1, -14, [{ d: 'M-22 0Q-8 -16 12 0Q-8 16 -22 0ZM12 0Q22 -16 30 -12Q24 0 30 12Q22 16 12 0M-6 -9Q0 -20 8 -8', c: '#FF6A3D' }, { d: 'M-13 -2v.1', c: WHITE, w: 5 }]),
    ],
  },
  {
    id: 'halloween', from: [10, 1], to: [10, 31], left: '#FF8A1F', right: '#A45CFF', button: '#A45CFF', wall: '#0F0816', pattern: brick('#0D0713', '#1F1329', '#261732'), glow: '#FF8A1F',
    art: [
      { d: 'M390 48L286 70M390 48L300 132M390 48L340 176M390 48L386 182M344 58Q342 70 352 84Q362 90 369 106Q380 104 388 110M314 64Q312 92 326 108Q344 116 354 138Q370 134 387 144', c: '#CDB6FF', w: 1.8 },
      ...([[56, 84, 1, -10], [226, 92, 0.7, 12], [24, 262, 0.8, 8]] as const).flatMap(([x, y, k, r]) => at(x, y, k, r, [{ d: BAT, c: '#A45CFF', w: 2.4 }])),
    ],
    tops: [
      at(0, 0, 1.05, 8, [{ d: 'M0 -14C-34 -26 -38 22 -10 20Q0 23 10 20C38 22 34 -26 0 -14ZM0 -14Q0 -24 8 -26', c: '#FF8A1F' }, { d: 'M-14 -1l5 -7l5 7ZM4 -1l5 -7l5 7ZM-15 7l6 5l4 -4l5 5l5 -5l4 4l6 -5', c: '#FFD23D', w: 2.2 }]),
      at(0, 0, 1.05, 8, [{ d: 'M-16 20V-6Q-16 -24 0 -24Q16 -24 16 -6V20L8 13L0 20L-8 13Z', c: WHITE }, { d: 'M-6 -7v3M6 -7v3M0 3v1', c: '#A45CFF', w: 4 }]),
    ],
  },
  {
    id: 'christmas', from: [12, 1], to: [12, 25], left: RED, right: GREEN, button: GOLD, wall: '#08110C', pattern: brick('#07100B', '#14231B', '#182A20'), glow: GOLD,
    art: [{ d: 'M-5 54Q45 84 98 60T200 62T300 60T396 54', c: '#2F7A4A', w: 2 }],
    bulbs: [[18, 66], [48, 71], [78, 68], [108, 57], [138, 55], [168, 63], [198, 63], [228, 70], [258, 71], [288, 64], [318, 55], [348, 55], [376, 60]].map(([x, y], i) => [x, y + 8, [RED, GOLD, '#3BFF8A', '#4DB8FF'][i % 4]]),
    tops: [
      at(-6, 2, 0.95, 14, [{ d: 'M-26 4Q-18 -40 14 -38Q34 -34 40 -12Q24 -22 22 4', c: RED }, { d: 'M-31 4H27a6 6 0 0 1 0 13H-31a6 6 0 0 1 0-13Z', c: WHITE }, { d: 'M42 -12a6 6 0 1 0 .1 0', c: WHITE }]),
      at(0, 0, 1, 12, [{ d: 'M-16 14Q-10 8 -10 -4Q-10 -18 0 -18Q10 -18 10 -4Q10 8 16 14ZM-4 19Q0 24 4 19', c: GOLD }, { d: 'M0 -20Q-20 -36 -20 -22T0 -20Q20 -36 20 -22T0 -20', c: RED }]),
    ],
    fall: { n: 18, size: 8, box: '0 0 8 8', draw: (i) => <Circle cx={4} cy={4} r={1.8 + (i % 4) * 0.7} fill="#FFFFFF" /> },
  },
];

/** その日の飾りつけ */
export function seasonOf(d: Date): Season {
  const n = (d.getMonth() + 1) * 100 + d.getDate();
  return SEASONS.find((s) => s.from && s.to && n >= s.from[0] * 100 + s.from[1] && n <= s.to[0] * 100 + s.to[1]) ?? PLAIN;
}

/** #RRGGBB を白に近づける（管のまん中の色） */
export const pale = (hex: string, k = 0.62) => `#${[1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16); return Math.round(v + (255 - v) * k).toString(16).padStart(2, '0'); }).join('')}`;

/** 小さい飾りのネオン管。ぼかしのかわりに、太くて薄い線を重ねる */
export function Tubes({ of }: { of: Tube[] }) {
  return of.map((p, i) => {
    const w = p.w ?? 3;
    return (
      <G key={i} transform={p.t} fill="none" strokeLinecap="round" strokeLinejoin="round">
        {([[13, 0.07], [9, 0.11], [5.5, 0.2], [2.2, 0.6]] as const).map(([more, o]) => <Path key={more} d={p.d} stroke={p.c} strokeOpacity={o} strokeWidth={w + more} />)}
        <Path d={p.d} stroke={pale(p.c)} strokeWidth={w} />
      </G>
    );
  });
}
