import React, { useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { Photo } from '../data';
import { fx } from '../fx';
import { C } from '../theme';
import { PhotoView } from './ui';

/** 自分の分（1枚目） */
export const partOf = (p: Photo) => (p.kind === 'composite' ? p.parts[0] : p);
/** 1枚目（自分の写真）だけ、もう片方の面のものにする */
export const swapFirst = (p: Photo, other: Photo): Photo => (p.kind === 'composite' ? { ...p, parts: [partOf(other), ...p.parts.slice(1)] } : p);

const TURN = 190; // 真横になるまで（ミリ秒）

/**
 * 自分の写真を押すと、その1枚だけがくるっと裏返る（「今日」の裏返しと同じ動き）。見えているほうが表になる。
 * outer=外カメ、inner=内カメ。top=小さいますでは、名前に重ならないように印を上に置く
 */
export function TurnPhoto({ outer, inner, on, onTurn, top }: { outer: Photo; inner: Photo; on: boolean; /** だめだったら false を返す（もとに戻す） */ onTurn: (inner: boolean) => Promise<boolean> | void; top?: boolean }) {
  const [want, setWant] = useState<boolean | null>(null); // 返事を待っている間は、選んだほうを先に見せる
  const now = want ?? on;
  const turn = useRef(new Animated.Value(0)).current; // -1〜1 で -90度〜90度
  const busy = useRef(false);
  const go = (to: boolean) => new Promise<void>((ok) => {
    const spin = (v: number, easing: (t: number) => number) => (then: () => void) => Animated.timing(turn, { toValue: v, duration: TURN, easing, useNativeDriver: true }).start(then);
    spin(1, Easing.in(Easing.quad))(() => { setWant(to); turn.setValue(-1); spin(0, Easing.out(Easing.quad))(ok); });
  });
  const press = async () => {
    if (busy.current) return;
    busy.current = true;
    const to = !now;
    const calm = await AccessibilityInfo.isReduceMotionEnabled().catch(() => false);
    fx.flip(calm ? 0 : TURN * 2);
    if (calm) setWant(to);
    const [ok] = await Promise.all([onTurn(to), calm ? null : go(to)]);
    if (ok === false && !calm) await go(!to);
    setWant(null);
    busy.current = false;
  };
  return (
    <Pressable onPress={press} style={{ width: '100%', height: '100%', backgroundColor: C.surface2 }} accessibilityRole="button"
      accessibilityLabel={`あなたの写真。今は${now ? '内カメ' : '外カメ'}が表。押すと裏返す`}>
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ perspective: 700 }, { rotateY: turn.interpolate({ inputRange: [-1, 1], outputRange: ['-90deg', '90deg'] }) }, { scale: turn.interpolate({ inputRange: [-1, 0, 1], outputRange: [0.86, 1, 0.86] }) }] }]}>
        {/* 裏返した瞬間に白くならないように、2枚とも置いておく */}
        {[outer, inner].map((p, i) => <View key={i} style={[StyleSheet.absoluteFill, { opacity: (i === 1) === now ? 1 : 0 }]}><PhotoView photo={p} /></View>)}
      </Animated.View>
      <View pointerEvents="none" style={[s.mark, top ? { top: 6 } : { bottom: 8 }]}>
        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={C.ink} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5" />
        </Svg>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  mark: { position: 'absolute', right: 8, width: 34, height: 34, borderRadius: 17, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' },
});
