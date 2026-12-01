/** Linx の色。黒の背景に、つながりの青を1色だけ */
export const C = {
  bg: '#000000',
  surface: '#15151B',
  surface2: '#1D1D25',
  line: '#2A2A33',
  ink: '#F2F2F4',
  muted: '#9A9AA3',
  accent: '#7D92FF',
  navy: '#1B2140',
  gold: '#F0A21A',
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
