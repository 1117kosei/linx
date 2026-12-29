import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import type { Sheet } from '../photoSheets';
import { birthShape } from './BirthPhoto';
import { H, TOP } from './DayNumber';

/** 写真の上の数字1つ。key=投稿と人、who=人、x, y=まん中の場所、size=高さ、w=幅、rot=かたむき（ラジアン） */
export type Mark = { key: string; who: string; month: number; day: number; x: number; y: number; w: number; size: number; rot: number };
/** still=指で動かしている間（ふくらむ動きをつけない） */
export type MarksProps = { marks: Mark[]; w: number; h: number; still: boolean; /** 下の写真の並び。奥から順 */ sheets: Sheet[] };

/** もう1回見せた数字と、アプリを開いてすぐの（前からある）数字は、動かさずに出す */
const known = new Set<string>();
const opened = Date.now();
/** これから貼る数字。取り消してからもう1回貼ったときも、動くようにする */
export const sticking = (key: string) => { known.delete(key); };

/** 数字がついた・動いたときに知らせる。moved=ふくらませる数字、at=波紋を出す数字（新しくついたのと、自分が貼り直したの） */
export function useLanded(marks: Mark[], still: boolean, onLand: (moved: Mark[], at?: Mark) => void) {
  const was = useRef<{ marks: Map<string, Mark>; still: boolean } | null>(null);
  useEffect(() => {
    const old = was.current;
    const fresh = marks.filter((m) => !known.has(m.key) && Date.now() - opened > 3000);
    const moved = marks.filter((m) => { const b = old?.marks.get(m.key); return !!b && b.w === m.w && Math.hypot(b.x - m.x, b.y - m.y) > 1; });
    const calm = !still && !old?.still; // 指で動かした分は、ふくらませない
    const mine = marks.find((m) => m.who === 'me');
    const at = still ? undefined : fresh[0] ?? (old?.still || (mine && moved.includes(mine)) ? mine : undefined);
    marks.forEach((m) => known.add(m.key));
    was.current = { marks: new Map(marks.map((m) => [m.key, m])), still };
    onLand(calm ? [...fresh, ...moved] : [], at);
  }, [marks, still, onLand]);
}

/** 透ける白い数字。ガラスを描けないときだけ使う。ガラスは BirthMarks.tsx（アプリ版）と BirthMarks.web.tsx */
export function PlainMarks({ marks, still }: MarksProps) {
  const [wave, setWave] = useState<{ x: number; y: number; n: number } | null>(null);
  useLanded(marks, still, useCallback((_, at) => { if (at) setWave((w) => ({ x: at.x, y: at.y, n: (w?.n ?? 0) + 1 })); }, []));
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
      {wave && <Rings key={wave.n} x={wave.x} y={wave.y} />}
      {marks.map((m) => <One key={m.key} m={m} />)}
    </View>
  );
}

/** 波紋。写真はゆらせないので、うすい白い輪が広がって消える */
function Rings({ x, y }: { x: number; y: number }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let on = true;
    AccessibilityInfo.isReduceMotionEnabled().then((calm) => { if (on && !calm) Animated.timing(t, { toValue: 1, duration: 1400, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(); });
    return () => { on = false; t.stopAnimation(); };
  }, [t]);
  return (
    <>
      {[1, 0.72].map((k) => (
        <Animated.View key={k} style={{ position: 'absolute', left: x - 170, top: y - 170, width: 340, height: 340, borderRadius: 170, borderWidth: 3, borderColor: '#fff',
          opacity: t.interpolate({ inputRange: [0, 0.08, 1], outputRange: [0, 0.55 * k, 0] }), transform: [{ scale: t.interpolate({ inputRange: [0, 1], outputRange: [0.1, k] }) }] }} />
      ))}
    </>
  );
}

function One({ m }: { m: Mark }) {
  const { d, W } = birthShape(m.month, m.day);
  const grow = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.spring(grow, { toValue: 1, useNativeDriver: true, bounciness: 14 }).start(); }, [grow]);
  const pad = 40, k = m.size / H; // ふちの線がはみ出す分
  return (
    <Animated.View style={{ position: 'absolute', left: m.x - m.w / 2 - pad * k, top: m.y - m.size / 2 - pad * k, transform: [{ rotate: `${m.rot}rad` }, { scale: grow }] }}>
      <Svg width={(W + pad * 2) * k} height={(H + pad * 2) * k} viewBox={`${-pad} ${-TOP - pad} ${W + pad * 2} ${H + pad * 2}`}>
        <Defs>
          <LinearGradient id="rim" x1="0" y1="0" x2="0.3" y2="1">
            <Stop offset="0" stopColor="#fff" stopOpacity="0.95" /><Stop offset="0.6" stopColor="#fff" stopOpacity="0.35" /><Stop offset="1" stopColor="#fff" stopOpacity="0.6" />
          </LinearGradient>
        </Defs>
        <Path d={d} fill="none" stroke="#000" strokeOpacity={0.16} strokeWidth={56} strokeLinejoin="round" />
        <Path d={d} fill="#fff" fillOpacity={0.42} stroke="url(#rim)" strokeWidth={22} strokeLinejoin="round" />
      </Svg>
    </Animated.View>
  );
}
