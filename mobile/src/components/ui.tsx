import React from 'react';
import { Image, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';
import type { Friend, Photo, Shape } from '../data';
import { C, PALETTE } from '../theme';
import { useLook } from '../look';
import { sampleFace, samplePhoto } from '../samplePhotos';
import { Avatar as UIAvatar, AvatarFallback, AvatarImage } from './nativecn/Avatar';

/** 友達の丸いアイコン（NativeCN の Avatar。写真がなければ色＋頭文字） */
export function Avatar({ f, size = 40, ring }: { f: Friend; size?: number; ring?: string }) {
  return (
    <UIAvatar
      alt={f.name}
      style={{ width: size, height: size, borderRadius: size / 2, borderWidth: ring ? 3 : 0, borderColor: ring }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {f.photo ? <AvatarImage source={{ uri: f.photo }} /> : null}
      <AvatarFallback style={{ backgroundColor: f.color }}>
        <Text style={{ color: '#fff', fontWeight: '900', fontSize: size * 0.42 }}>{f.name.slice(0, 1)}</Text>
      </AvatarFallback>
    </UIAvatar>
  );
}

export function AvatarPile({ fs, size = 28 }: { fs: Friend[]; size?: number }) {
  return (
    <View style={{ flexDirection: 'row' }}>
      {fs.map((f, i) => (
        <View key={f.id} style={{ marginLeft: i ? -size * 0.3 : 0, borderRadius: size, borderWidth: 2, borderColor: C.bg }}>
          <Avatar f={f} size={size} />
        </View>
      ))}
    </View>
  );
}

/** 2つの輪のマーク。gap=0.5 でロゴと同じ重なり、1 で離れる */
export function RingsMark({ size = 24, left = C.ink, right = C.accent, gap = 0.5 }:
  { size?: number; left?: string; right?: string; gap?: number }) {
  const r = size * 0.3, sw = size * 0.11, off = (r * (1.43 + (gap - 0.5) * 3.3)) / 2, w = off * 2 + r * 2 + sw * 2;
  return (
    <Svg width={w} height={size} viewBox={`0 0 ${w} ${size}`}>
      <Circle cx={w / 2 - off} cy={size / 2} r={r} stroke={left} strokeWidth={sw} fill="none" />
      <Circle cx={w / 2 + off} cy={size / 2} r={r} stroke={right} strokeWidth={sw} fill="none" />
    </Svg>
  );
}

// 「linx」の文字の形（Unbounded ExtraBold）
export const WORD = 'M0 -770H229V0H0ZM277 -584 392 -560 506 -584V0H277ZM392 -622Q334 -622 298 -651Q262 -680 262 -729Q262 -779 298 -808Q334 -837 392 -837Q452 -837 487 -808Q523 -779 523 -729Q523 -680 487 -651Q452 -622 392 -622ZM527 -573H756L795 -336V0H566V-371ZM999 -590Q1083 -590 1141 -557Q1199 -524 1230 -464Q1262 -403 1262 -322V0H1032V-289Q1032 -345 1002 -375Q973 -405 919 -405Q881 -405 853 -389Q825 -373 810 -344Q795 -315 795 -274L726 -310Q739 -403 778 -465Q818 -527 875 -558Q932 -590 999 -590ZM1236 0 1498 -319V-261L1251 -573H1503L1654 -386H1592L1742 -573H1993L1736 -258L1723 -341L2008 0H1748L1586 -199H1652L1491 0Z';

export function Logo({ color }: { color?: string }) {
  const look = useLook();
  const ink = color ?? look.ink;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }} accessible accessibilityRole="image" accessibilityLabel="linx">
      <RingsMark size={24} left={ink} right={ink} />
      <Svg width={42.2} height={17.7} viewBox="0 -840 2009 844"><Path d={WORD} fill={ink} /></Svg>
    </View>
  );
}

// ハートと星の形（100x100）
const HEART = 'M50 86 C20 66 6 48 13 30 C20 13 42 11 50 29 C58 11 80 13 87 30 C94 48 80 66 50 86 Z';
const STAR = (() => {
  const p: string[] = [];
  for (let k = 0; k < 10; k++) {
    const r = k % 2 === 0 ? 42 : 18, a = -Math.PI / 2 + (k * Math.PI) / 5;
    p.push(`${(50 + r * Math.cos(a)).toFixed(1)} ${(54 + r * Math.sin(a)).toFixed(1)}`);
  }
  return `M${p.join(' L')} Z`;
})();

export function ShapeIcon({ shape, size = 20, color = '#fff', fill = false, stroke = 10 }:
  { shape: Shape; size?: number; color?: string; fill?: boolean; stroke?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Path d={shape === 'heart' ? HEART : STAR} stroke={color} strokeWidth={stroke} strokeLinejoin="round" fill={fill ? color : 'none'} />
    </Svg>
  );
}

/** ダミー写真の絵柄 */
const EMOJI = ['🐈', '🎧', '🍰', '🌿', '🌊', '🎹', '☕', '📚', '🍜', '🎸', '🌙', '🌅', '⚽', '🎞️', '🍣', '🛼'];

/** まだ見られない友達の裏: 明かりの消えたネオン管の顔 */
function DarkFace({ style }: { style?: ViewStyle }) {
  return (
    <View accessibilityLabel="まだ見られない裏" style={[{ width: '100%', height: '100%', backgroundColor: '#0C0A14' }, style]}>
      <Svg width="100%" height="100%" viewBox="0 0 120 160">
        {(['#1D1A2A', '#575169'] as const).map((c, i) => (
          <G key={c} fill="none" stroke={c} strokeWidth={i ? 2.5 : 8} strokeLinecap="round">
            <Circle cx={60} cy={64} r={24} /><Path d="M16 136C20 110 38 100 60 100C82 100 100 110 104 136" />
          </G>
        ))}
      </Svg>
    </View>
  );
}

export function PhotoView({ photo, style, labels, emojiSize = 64 }: { photo: Photo; style?: ViewStyle; labels?: string[]; emojiSize?: number }) {
  if (photo.kind === 'uri') {
    return (
      <View style={[{ width: '100%', height: '100%' }, style]}>
        {photo.uri ? <Image source={{ uri: photo.uri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : <View style={{ flex: 1, backgroundColor: C.surface2 }} />}
      </View>
    );
  }
  if (photo.kind === 'placeholder') {
    return (
      <View style={[{ width: '100%', height: '100%', backgroundColor: C.surface }, style]}>
        <Image source={photo.face ? sampleFace(photo.seed) : samplePhoto(photo.seed)} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
      </View>
    );
  }
  if (photo.kind === 'locked') return <DarkFace style={style} />;
  // いっしょに撮った写真: 2人は上下、3人以上は2列（奇数は1枚目が横いっぱい）
  const parts = photo.parts;
  const lab = labels ?? photo.labels;
  if (parts.length <= 2) {
    // 遠隔リンクは左右に並べる（離れた2つの場所）
    return (
      <View style={[{ width: '100%', height: '100%', gap: 2, backgroundColor: C.bg, flexDirection: photo.side ? 'row' : 'column' }, style]}>
        {parts.map((p, i) => (
          <View key={i} style={{ flex: 1, overflow: 'hidden' }}>
            <PhotoView photo={p} />
            {lab?.[i] ? <Text style={s.plabel}>{lab[i]}</Text> : null}
          </View>
        ))}
      </View>
    );
  }
  const odd = parts.length % 2 === 1;
  const rows: Photo[][] = [];
  const idx: number[][] = [];
  let i = 0;
  if (odd) { rows.push([parts[0]]); idx.push([0]); i = 1; }
  for (; i < parts.length; i += 2) { rows.push(parts.slice(i, i + 2)); idx.push([i, i + 1]); }
  return (
    <View style={[{ width: '100%', height: '100%', gap: 2, backgroundColor: C.bg }, style]}>
      {rows.map((row, r) => (
        <View key={r} style={{ flex: 1, flexDirection: 'row', gap: 2 }}>
          {row.map((p, j) => (
            <View key={j} style={{ flex: 1, overflow: 'hidden' }}>
              <PhotoView photo={p} />
              {lab?.[idx[r][j]] ? <Text style={s.plabel}>{lab[idx[r][j]]}</Text> : null}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

/** 撮る画面の枠と、撮った1枚の形。どの画面でもこの形のまま見せて、写る範囲を変えない */
export const SHOT = 3 / 4;

/** いっしょに撮った写真の並べ方。1段ごとの枚数（3人だけは、左に大きく1枚＋右に2枚） */
export function rowsOf(n: number) {
  const rows = Math.ceil(n / 4);
  return Array.from({ length: rows }, (_, i) => Math.floor((n + i) / rows));
}

/** 並べた全体の横÷縦 */
export function togetherRatio(photo: Photo) {
  const n = photo.kind === 'composite' ? photo.parts.length : 1;
  if (n === 3) return SHOT * 1.5;
  if (n === 4) return SHOT;
  return 1 / rowsOf(n).reduce((h, k) => h + 1 / (SHOT * k), 0);
}

/** 写真を切らずに見せる（撮ったときに枠の中に見えた範囲のまま）。幅いっぱいで、高さは人数で決まる */
export function Together({ photo, labels, style }: { photo: Photo; labels?: string[]; style?: ViewStyle }) {
  const parts = photo.kind === 'composite' ? photo.parts : [photo];
  const lab = labels ?? (photo.kind === 'composite' ? photo.labels : undefined);
  const cell = (i: number) => (
    <View key={i} style={{ flex: 1, overflow: 'hidden' }}>
      <PhotoView photo={parts[i]} />
      {lab?.[i] ? <Text style={s.plabel}>{lab[i]}</Text> : null}
    </View>
  );
  const box: ViewStyle = { width: '100%', aspectRatio: togetherRatio(photo), gap: 2, backgroundColor: C.bg, overflow: 'hidden' };
  if (parts.length === 3) {
    return <View style={[box, { flexDirection: 'row' }, style]}><View style={{ flex: 2 }}>{cell(0)}</View><View style={{ flex: 1, gap: 2 }}>{cell(1)}{cell(2)}</View></View>;
  }
  const rows = parts.length === 4 ? [2, 2] : rowsOf(parts.length);
  let at = 0;
  return (
    <View style={[box, style]}>
      {rows.map((k, r) => {
        const from = at;
        at += k;
        return <View key={r} style={{ flex: 12 / k, flexDirection: 'row', gap: 2 }}>{Array.from({ length: k }, (_, j) => cell(from + j))}</View>;
      })}
    </View>
  );
}

/** neon=暗い裏の上に出すときは、白黒を入れかえる */
export function Toast({ text, neon }: { text: string; neon?: boolean }) {
  return (
    <View pointerEvents="none" style={s.toastWrap}>
      <Text style={[s.toast, neon && { backgroundColor: C.bg, color: C.ink }]}>{text}</Text>
    </View>
  );
}

export function Sub({ children, style }: { children: React.ReactNode; style?: object }) {
  return <Text style={[{ color: C.muted, fontSize: 12 }, style]}>{children}</Text>;
}

const s = StyleSheet.create({
  plabel: {
    position: 'absolute', left: 8, bottom: 8, color: '#fff', fontSize: 11, fontWeight: '700',
    backgroundColor: 'rgba(0,0,0,.45)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, overflow: 'hidden',
  },
  toastWrap: { position: 'absolute', left: 0, right: 0, bottom: 190, alignItems: 'center' },
  toast: {
    backgroundColor: C.ink, color: C.bg, fontWeight: '800', fontSize: 14, paddingHorizontal: 16, paddingVertical: 10,
    borderRadius: 999, overflow: 'hidden',
  },
});
