import React, { useEffect, useId, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { ClipPath, Defs, Ellipse, G, Image as SvgImage, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import type { Photo } from '../data';
import { useLook } from '../look';
import { pale, PLAIN, type Tube, Tubes } from '../seasons';
import { sampleFace, samplePhoto } from '../samplePhotos';
import { BOTTOM, digitsOf, H, TOP } from './DayNumber';
import { rowsOf, Together } from './ui';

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

export const srcOf = (p: Photo) => (p.kind === 'uri' ? (p.uri ? { uri: p.uri } : undefined) : p.kind === 'placeholder' ? (p.face ? sampleFace(p.seed) : samplePhoto(p.seed)) : undefined);
const PAD = 70; // 光が数字の外にはみ出す分
// ぼかしを使わず、太くて薄い線を重ねて光らせる（どのスマホでも同じ見た目で、重くならない）
export const GLOW = [[120, 0.05], [94, 0.07], [70, 0.1], [50, 0.15], [34, 0.3], [22, 0.75]] as const;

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

/** 写真と写真の境目（枠の中の割合。横線は y だけ、縦線は x） */
export function seams(n: number) {
  if (n === 3) return [{ x: 2 / 3, from: 0, to: 1 }, { y: 1 / 2, from: 2 / 3, to: 1 }];
  const rows = n === 4 ? [2, 2] : rowsOf(n);
  const all = rows.reduce((h, k) => h + 1 / k, 0); // 1人ずつが同じ形なので、段の高さは人数に反比例する
  const out: { x?: number; y?: number; from: number; to: number }[] = [];
  let top = 0;
  rows.forEach((k, r) => {
    const bottom = top + 1 / k / all;
    if (r) out.push({ y: top, from: 0, to: 1 });
    for (let i = 1; i < k; i++) out.push({ x: i / k, from: top, to: bottom });
    top = bottom;
  });
  return out;
}
const pct = (v: number) => `${v * 100}%` as const;

/** いっしょに撮った写真は1つの投稿なので、くっつけたまま（表の Together と同じ並び）1つのネオン管の枠に入れる。光は左右で色が違う */
export function NeonTogether({ photo, onLocked }: { photo: Photo; onLocked: () => void }) {
  const { neon, bg } = useLook();
  const { left: a, right: b, tops } = neon?.season ?? PLAIN;
  const locked = photo.kind === 'locked' || (photo.kind === 'composite' && photo.parts.some((p) => p.kind === 'locked'));
  const light = (o: Animated.Value | undefined, c: string, dx: number) => (
    <Animated.View pointerEvents="none" style={[s.tube, { opacity: o, boxShadow: `${dx}px 0 8px ${c}, ${dx * 2}px 0 24px ${c}, ${dx * 3}px 0 54px ${c}99, inset ${-dx}px 0 10px ${c}, inset ${-dx * 3}px 0 26px -6px ${c}` }]} />
  );
  const top = (o: Animated.Value | undefined, of: Tube[], side: object) => (
    <Animated.View pointerEvents="none" style={[s.top, side, { opacity: o }]}><Svg width="100%" height="100%" viewBox="-56 -52 112 104"><Tubes of={of} /></Svg></Animated.View>
  );
  return (
    <View style={s.frame}>
      <View style={{ borderRadius: 14, overflow: 'hidden' }}>
        <Together photo={photo} />
        {/* 明かりがつくまでは暗い */}
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: bg, opacity: neon?.left.interpolate({ inputRange: [0.13, 1], outputRange: [0.75, 0] }) }]} />
      </View>
      {/* 境目にも細い管。すき間は広げずに、上から重ねる */}
      {seams(photo.kind === 'composite' ? photo.parts.length : 1).map((m, i) => (
        <Animated.View key={i} pointerEvents="none" style={[s.seam, { opacity: neon?.left, boxShadow: m.x === undefined ? `0 0 5px ${a}, 0 -3px 14px ${a}, 0 3px 14px ${b}` : `-1px 0 5px ${a}, 1px 0 5px ${b}, -4px 0 14px ${a}, 4px 0 14px ${b}` },
          m.x === undefined ? { top: pct(m.y ?? 0), left: pct(m.from), right: pct(1 - m.to), height: 3, marginTop: -1.5 } : { left: pct(m.x), top: pct(m.from), bottom: pct(1 - m.to), width: 3, marginLeft: -1.5 }]} />
      ))}
      {light(neon?.left, a, -4)}
      {light(neon?.right, b, 4)}
      {tops && top(neon?.left, tops[0], { left: -14 })}
      {tops && top(neon?.right, tops[1], { right: -24 })}
      {locked && (
        <Pressable onPress={onLocked} style={s.lockRow} hitSlop={8} accessibilityRole="button" accessibilityLabel="内カメでいっしょに撮った友達の裏が見られます。押すと撮りに行く">
          <Text style={s.lock}>いっしょに内カメで撮ると、明かりがつく</Text>
        </Pressable>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  frame: { marginHorizontal: 16, marginVertical: 4 },
  lockRow: { position: 'absolute', left: 0, right: 0, bottom: 14, alignItems: 'center' },
  lock: { color: '#FFFFFF', fontSize: 13, fontWeight: '700', backgroundColor: 'rgba(0,0,0,.7)', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, overflow: 'hidden' },
  top: { position: 'absolute', top: -56, width: 112, height: 104 },
  seam: { position: 'absolute', backgroundColor: '#FFF4FC' },
  tube: { position: 'absolute', left: -3, right: -3, top: -3, bottom: -3, borderRadius: 16, borderWidth: 3, borderColor: '#FFF4FC' },
});
