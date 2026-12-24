import React, { useEffect, useId, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { ClipPath, Defs, Ellipse, G, Image as SvgImage, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import type { Photo } from '../data';
import { useLook } from '../look';
import { pale, PLAIN, Tubes } from '../seasons';
import { sampleFace, samplePhoto } from '../samplePhotos';
import { BOTTOM, digitsOf, H, TOP } from './DayNumber';
import { PhotoView, rowsOf, SHOT } from './ui';

/** 部品の id。画面に2つ以上あってもぶつからないようにする */
const useKey = () => useId().replace(/[^a-zA-Z0-9]/g, '');

/** 秘密基地の壁。ネオン管の光がまわりにうつる */
export function NeonWall() {
  const { neon } = useLook();
  const season = neon?.season ?? PLAIN;
  const k = useKey();
  const glow = (id: string, cx: string, cy: string, r: string, color: string, o: number) => (
    <RadialGradient id={id} cx={cx} cy={cy} rx={r} ry={r} fx={cx} fy={cy}><Stop offset="0" stopColor={color} stopOpacity={o} /><Stop offset="1" stopColor={color} stopOpacity={0} /></RadialGradient>
  );
  const light = (id: string) => <Svg width="100%" height="100%"><Defs>{
    id === 'a' ? glow(`a${k}`, '18%', '20%', '55%', season.left, 0.42) : glow(`b${k}`, '82%', '22%', '55%', season.right, 0.32)}{
    id === 'a' ? glow(`c${k}`, '50%', '78%', '65%', season.glow, 0.3) : null}</Defs>
    <Rect width="100%" height="100%" fill={`url(#${id}${k})`} />{id === 'a' ? <Rect width="100%" height="100%" fill={`url(#c${k})`} /> : null}</Svg>;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%">
        <Defs>
          {season.pattern(`w${k}`)}
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#w${k})`} />
      </Svg>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: neon?.left }]}>{light('a')}</Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: neon?.right }]}>{light('b')}</Animated.View>
    </View>
  );
}

/** 日付のうしろの飾り。日付といっしょに動くように、スクロールの中のいちばん上に置く（top=ヘッダーの高さの分） */
export function SeasonArt({ top }: { top: number }) {
  const { neon } = useLook();
  if (!neon?.season.art) return null;
  const { art, bulbs } = neon.season;
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: -top, aspectRatio: 390 / 320, opacity: neon.left }}>
      <Svg width="100%" height="100%" viewBox="0 0 390 320">
        <Tubes of={art} />
        {bulbs?.map(([x, y, c]) => (
          <G key={x}>
            {([[9, 0.1], [6, 0.18], [3, 0.4]] as const).map(([r, o]) => <Ellipse key={r} cx={x} cy={y} rx={4 + r} ry={6 + r} fill={c} fillOpacity={o} />)}
            <Ellipse cx={x} cy={y} rx={4} ry={6} fill={pale(c, 0.45)} />
          </G>
        ))}
      </Svg>
    </Animated.View>
  );
}

/** 雪や花びらが、画面の上からふる。「視差効果を減らす」のときは出さない */
export function SeasonFall({ on }: { on: boolean }) {
  const { neon } = useLook();
  const { height } = useWindowDimensions();
  const slow = useRef(new Animated.Value(0)).current;
  const fast = useRef(new Animated.Value(0)).current;
  const [calm, setCalm] = useState(true);
  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then(setCalm).catch(() => {}); }, []);
  const fall = neon?.season.fall;
  const go = on && !calm && !!fall;
  useEffect(() => {
    if (!go) return;
    const loop = (v: Animated.Value, duration: number) => Animated.loop(Animated.timing(v, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: true }));
    const a = [loop(slow, 15000), loop(fast, 10000)];
    a.forEach((x) => x.start());
    return () => a.forEach((x) => x.stop());
  }, [go, slow, fast]);
  if (!go || !fall) return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
      {Array.from({ length: fall.n }, (_, i) => {
        const v = i % 2 ? slow : fast;
        // 1つずつ違う高さから始めて、下まで落ちたら上に戻る
        const p = ((i * 0.37) % 0.96) + 0.02;
        const path = (from: number, to: number) => { const mid = from + (to - from) * p; return { inputRange: [0, 1 - p, 1 - p + 0.0001, 1], outputRange: [mid, to, from, mid] }; };
        const turn = path(0, 360);
        const drift = (i % 2 ? 1 : -1) * (14 + ((i * 7) % 26));
        return (
          <Animated.View key={i} style={{ position: 'absolute', top: 0, left: `${(i * 61) % 97}%`, width: fall.size, height: fall.size, opacity: 0.9,
            transform: [{ translateY: v.interpolate(path(-20, height)) }, { translateX: v.interpolate(path(0, drift)) },
              ...(fall.spin ? [{ rotate: v.interpolate({ ...turn, outputRange: turn.outputRange.map((d) => `${d}deg`) }) }] : [])] }}>
            <Svg width="100%" height="100%" viewBox={fall.box}>{fall.draw(i)}</Svg>
          </Animated.View>
        );
      })}
    </View>
  );
}

const srcOf = (p: Photo) => (p.kind === 'uri' ? (p.uri ? { uri: p.uri } : undefined) : p.kind === 'placeholder' ? (p.face ? sampleFace(p.seed) : samplePhoto(p.seed)) : undefined);
const PAD = 70; // 光が数字の外にはみ出す分
// ぼかしを使わず、太くて薄い線を重ねて光らせる（どのスマホでも同じ見た目で、重くならない）
const GLOW = [[120, 0.05], [94, 0.07], [70, 0.1], [50, 0.15], [34, 0.3], [22, 0.75]] as const;

/** ネオン管の日付。左右で色が違う（ふだんはピンクと水色）。撮ってあれば、管の中に自分の内カメの写真が入る */
export function NeonNumber({ day, photo, onPress, label }: { day: number; photo?: Photo; onPress: () => void; label: string }) {
  const { neon, bg } = useLook();
  const season = neon?.season ?? PLAIN;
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
            <Rect x={0} y={-TOP} width={ink} height={H} fill={bg} fillOpacity={0.3} />
          </G>
        </Svg>
      )}
      {tube(left, season.left, neon?.left)}
      {tube(right, season.right, neon?.right)}
    </Pressable>
  );
}

const GAP = 16;

/** いっしょに撮った写真を、1枚ずつネオン管の枠に入れて並べる。並び方は表の Together と同じで、写真は切らない */
export function NeonTogether({ photo }: { photo: Photo }) {
  const { neon, bg } = useLook();
  const season = neon?.season ?? PLAIN;
  const parts = photo.kind === 'composite' ? photo.parts : [photo];
  const cell = (i: number, fill?: boolean) => {
    const first = i % 2 === 0;
    const c = first ? season.left : season.right;
    const o = first ? neon?.left : neon?.right;
    return (
      <View key={i} style={[{ flex: 1 }, !fill && { flex: undefined, flexGrow: 1, flexBasis: 0, aspectRatio: SHOT }]}>
        <View style={{ flex: 1, borderRadius: 14, overflow: 'hidden' }}>
          <PhotoView photo={parts[i]} />
          {/* 明かりがつくまでは暗い */}
          <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: bg, opacity: o?.interpolate({ inputRange: [0.13, 1], outputRange: [0.75, 0] }) }]} />
        </View>
        <Animated.View pointerEvents="none" style={[s.tube, { opacity: o, boxShadow: `0 0 6px ${c}, 0 0 22px ${c}, 0 0 54px ${c}99, inset 0 0 8px ${c}, inset 0 0 24px ${c}66` }]} />
        {/* イベントの飾りは、上の段の2枚だけにつける */}
        {season.tops && i < 2 && (
          <Animated.View pointerEvents="none" style={[s.top, { opacity: o }]}>
            <Svg width="100%" height="100%" viewBox="-56 -52 112 104"><Tubes of={season.tops[i]} /></Svg>
          </Animated.View>
        )}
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
  top: { position: 'absolute', right: -24, top: -56, width: 112, height: 104 },
  tube: { position: 'absolute', left: -3, right: -3, top: -3, bottom: -3, borderRadius: 16, borderWidth: 3, borderColor: '#FFF4FC' },
});
