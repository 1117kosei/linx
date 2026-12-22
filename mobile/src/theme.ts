/** Linx の色。白い紙に黒い文字。色は写真と友達が持ってくる */
export const C = {
  bg: '#FFFFFF',
  surface: '#F6F6F4',
  surface2: '#EDEDEA',
  line: '#E3E3DF',
  ink: '#111111',
  muted: '#6D6D6B',
  accent: '#111111',
  navy: '#1B2140',
  gold: '#F0A21A',
  /** 白い背景の上に金色で文字を書くとき */
  goldInk: '#8A5A00',
  /** 暗いカードや夜空の上で使う、つながりの青 */
  blue: '#7D92FF',
  skyTop: '#151B3D',
  skyBottom: '#07080F',
};

export const PALETTE = [
  '#12B886', '#3B5BFF', '#B06BFF', '#FF7A45', '#F0A21A', '#FF5C8A', '#22B8CF', '#94D82D',
  '#E64980', '#4C6EF5', '#20C997', '#FAB005', '#7950F2', '#FD7E14', '#15AABF', '#82C91E',
];

export const card = {
  backgroundColor: C.surface,
  borderColor: C.line,
  borderWidth: 1,
  borderRadius: 22,
  padding: 16,
} as const;
