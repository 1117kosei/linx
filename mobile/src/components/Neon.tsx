import React, { useId } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import Svg, { ClipPath, Defs, G, Image as SvgImage, Path, Pattern, RadialGradient, Rect, Stop } from 'react-native-svg';
import type { Photo } from '../data';
import { NEON, useLook } from '../look';
import { sampleFace, samplePhoto } from '../samplePhotos';
import { BOTTOM, digitsOf, H, TOP } from './DayNumber';
import { PhotoView, rowsOf, SHOT } from './ui';

/** 部品の id。画面に2つ以上あってもぶつからないようにする */
const useKey = () => useId().replace(/[^a-zA-Z0-9]/g, '');

/** 秘密基地のレンガの壁。ネオン管の光がまわりにうつる */
export function BrickWall() {
  const { neon } = useLook();
  const k = useKey();
  const glow = (id: string, cx: string, cy: string, r: string, color: string, o: number) => (
    <RadialGradient id={id} cx={cx} cy={cy} rx={r} ry={r} fx={cx} fy={cy}><Stop offset="0" stopColor={color} stopOpacity={o} /><Stop offset="1" stopColor={color} stopOpacity={0} /></RadialGradient>
  );
  const light = (id: string) => <Svg width="100%" height="100%"><Defs>{
    id === 'a' ? glow(`a${k}`, '18%', '20%', '55%', NEON.pink, 0.42) : glow(`b${k}`, '82%', '22%', '55%', NEON.cyan, 0.32)}{
    id === 'a' ? glow(`c${k}`, '50%', '78%', '65%', '#9B5CFF', 0.3) : null}</Defs>
    <Rect width="100%" height="100%" fill={`url(#${id}${k})`} />{id === 'a' ? <Rect width="100%" height="100%" fill={`url(#c${k})`} /> : null}</Svg>;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id={`w${k}`} width={64} height={40} patternUnits="userSpaceOnUse">
            <Rect width={64} height={40} fill="#0B0911" />
            <Rect x={1} y={1} width={62} height={18} rx={2} fill="#1B1826" />
            <Rect x={-31} y={21} width={62} height={18} rx={2} fill="#1B1826" />
            <Rect x={33} y={21} width={62} height={18} rx={2} fill="#211D2E" />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#w${k})`} />
      </Svg>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: neon?.pink }]}>{light('a')}</Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: neon?.cyan }]}>{light('b')}</Animated.View>
    </View>
  );
}

const srcOf = (p: Photo) => (p.kind === 'uri' ? (p.uri ? { uri: p.uri } : undefined) : p.kind === 'placeholder' ? (p.face ? sampleFace(p.seed) : samplePhoto(p.seed)) : undefined);
const PAD = 70; // 光が数字の外にはみ出す分
// ぼかしを使わず、太くて薄い線を重ねて光らせる（どのスマホでも同じ見た目で、重くならない）
const GLOW = [[120, 0.05], [94, 0.07], [70, 0.1], [50, 0.15], [34, 0.3], [22, 0.75]] as const;

/** ネオン管の日付。左がピンク、右が水色。撮ってあれば、管の中に自分の内カメの写真が入る */
export function NeonNumber({ day, photo, onPress, label }: { day: number; photo?: Photo; onPress: () => void; label: string }) {
  const { neon } = useLook();
  const k = useKey();
  const { left, right, ink, W } = digitsOf(day);
  const src = photo && srcOf(photo);
  const box = `${-PAD} ${-TOP - PAD} ${W + PAD * 2} ${H + PAD * 2}`;
  const out = { position: 'absolute', left: `${(-PAD / W) * 100}%`, right: `${(-PAD / W) * 100}%`, top: `${(-PAD / H) * 100}%`, bottom: `${(-PAD / H) * 100}%` } as const;
  const tube = (d: string, color: string, o?: Animated.Value) => (
    <Animated.View pointerEvents="none" style={[out, { opacity: o }]}>
      <Svg width="100%" height="100%" viewBox={box}>
        <G fill="none" strokeLinejoin="round">
          {GLOW.map(([w, a]) => <Path key={w} d={d} stroke={color} strokeWidth={w} strokeOpacity={a} />)}
          <Path d={d} stroke="#FFF4FC" strokeWidth={10} />
        </G>
      </Svg>
    </Animated.View>
  );
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={{ width: '100%', aspectRatio: W / H }}>
      {src && (
        <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox={`0 ${-TOP} ${W} ${H}`}>
          <Defs><ClipPath id={`n${k}`}><Path d={left + right} /></ClipPath></Defs>
          <G clipPath={`url(#n${k})`}>
            <SvgImage href={src} x={0} y={-TOP} width={ink} height={TOP + BOTTOM} preserveAspectRatio="xMidYMid slice" />
            <Rect x={0} y={-TOP} width={ink} height={H} fill={NEON.wall} fillOpacity={0.3} />
          </G>
        </Svg>
      )}
      {tube(left, NEON.pink, neon?.pink)}
      {tube(right, NEON.cyan, neon?.cyan)}
    </Pressable>
  );
}

const GAP = 16;

/** いっしょに撮った写真を、1枚ずつネオン管の枠に入れて並べる。並び方は表の Together と同じで、写真は切らない */
export function NeonTogether({ photo }: { photo: Photo }) {
  const { neon } = useLook();
  const parts = photo.kind === 'composite' ? photo.parts : [photo];
  const cell = (i: number, fill?: boolean) => {
    const pink = i % 2 === 0;
    const c = pink ? NEON.pink : NEON.cyan;
    const o = pink ? neon?.pink : neon?.cyan;
    return (
      <View key={i} style={[{ flex: 1 }, !fill && { flex: undefined, flexGrow: 1, flexBasis: 0, aspectRatio: SHOT }]}>
        <View style={{ flex: 1, borderRadius: 14, overflow: 'hidden' }}>
          <PhotoView photo={parts[i]} />
          {/* 明かりがつくまでは暗い */}
          <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: NEON.wall, opacity: o?.interpolate({ inputRange: [0.13, 1], outputRange: [0.75, 0] }) }]} />
        </View>
        <Animated.View pointerEvents="none" style={[s.tube, { opacity: o, boxShadow: `0 0 6px ${c}, 0 0 22px ${c}, 0 0 54px ${c}99, inset 0 0 8px ${c}, inset 0 0 24px ${c}66` }]} />
      </View>
    );
  };
  if (parts.length === 3) {
    // 左の大きい1枚も同じ形になるように、すき間の分だけ広くする
    return (
      <View style={[s.frames, { flexDirection: 'row' }]}>
        <View style={{ flexGrow: 2, flexShrink: 0, flexBasis: GAP * SHOT }}>{cell(0, true)}</View>
        <View style={{ flexGrow: 1, flexShrink: 0, flexBasis: 0, gap: GAP }}>{[1, 2].map((i) => <View key={i} style={{ flexDirection: 'row' }}>{cell(i)}</View>)}</View>
      </View>
    );
  }
  let at = 0;
  return (
    <View style={s.frames}>
      {(parts.length === 4 ? [2, 2] : rowsOf(parts.length)).map((n, r) => {
        const from = at;
        at += n;
        return <View key={r} style={{ flexDirection: 'row', gap: GAP }}>{Array.from({ length: n }, (_, j) => cell(from + j))}</View>;
      })}
    </View>
  );
}

const s = StyleSheet.create({
  frames: { gap: GAP, marginHorizontal: GAP, marginVertical: 4 },
  tube: { position: 'absolute', left: -3, right: -3, top: -3, bottom: -3, borderRadius: 16, borderWidth: 3, borderColor: '#FFF4FC' },
});
