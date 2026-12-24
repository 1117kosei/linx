import { createContext, useContext, useEffect, useMemo, useRef } from 'react';
import { AccessibilityInfo, Animated } from 'react-native';
import type { Season } from './seasons';
import { C } from './theme';

/** 「今日」の表（白い紙）と裏（ネオンの秘密基地）で、同じ部品の色だけを変える */
export type Look = { bg: string; ink: string; muted: string; accent: string; neon: { season: Season; left: Animated.Value; right: Animated.Value } | null };

export const PAPER: Look = { bg: C.bg, ink: C.ink, muted: C.muted, accent: C.accent, neon: null };
/** 裏の文字の色。壁と光の色は seasons.tsx */
export const NEON = { ink: '#FFFFFF', muted: '#B9B4C9' };

const LookCtx = createContext<Look>(PAPER);
export const LookProvider = LookCtx.Provider;
export const useLook = () => useContext(LookCtx);

const OFF = 0.13; // 消えているネオン管の、うっすら見える明るさ

/** 裏の見た目。lit になると、ネオン管がチカチカッとしてからつく（右の色が少し遅れる）。「視差効果を減らす」ならすぐつく */
export function useNeonLook(lit: boolean, season: Season): Look {
  const left = useRef(new Animated.Value(OFF)).current;
  const right = useRef(new Animated.Value(OFF)).current;
  const calm = useRef(false);
  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then((v) => { calm.current = v; }).catch(() => {}); }, []);
  useEffect(() => {
    if (!lit || calm.current) { [left, right].forEach((v) => v.setValue(lit ? 1 : OFF)); return; }
    const on = (v: Animated.Value, slow: number) => Animated.sequence(
      ([[0.9, 180], [0.2, 90], [0.35, 380], [1, 90]] as const).map(([toValue, ms]) => Animated.timing(v, { toValue, duration: ms * slow, useNativeDriver: true })));
    const a = Animated.parallel([on(left, 1), on(right, 1.4)]);
    a.start();
    return () => a.stop();
  }, [lit, left, right]);
  return useMemo<Look>(() => ({ bg: season.wall, ink: NEON.ink, muted: NEON.muted, accent: NEON.ink, neon: { season, left, right } }), [season, left, right]);
}
