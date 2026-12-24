import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated } from 'react-native';
import { C } from './theme';

/** 「今日」の表（白い紙）と裏（ネオンの秘密基地）で、同じ部品の色だけを変える */
export type Look = { bg: string; ink: string; muted: string; accent: string; neon: { pink: Animated.Value; cyan: Animated.Value } | null };

export const PAPER: Look = { bg: C.bg, ink: C.ink, muted: C.muted, accent: C.accent, neon: null };
/** 裏の色。wall=壁のいちばん暗いところ */
export const NEON = { wall: '#0C0A14', ink: '#FFFFFF', muted: '#B9B4C9', pink: '#FF3DB8', cyan: '#2FD9FF', purple: '#B26BFF' };

const LookCtx = createContext<Look>(PAPER);
export const LookProvider = LookCtx.Provider;
export const useLook = () => useContext(LookCtx);

const OFF = 0.13; // 消えているネオン管の、うっすら見える明るさ

/** 裏の見た目。lit になると、ネオン管がチカチカッとしてからつく（水色が少し遅れる）。「視差効果を減らす」ならすぐつく */
export function useNeonLook(lit: boolean): Look {
  const pink = useRef(new Animated.Value(OFF)).current;
  const cyan = useRef(new Animated.Value(OFF)).current;
  const calm = useRef(false);
  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then((v) => { calm.current = v; }).catch(() => {}); }, []);
  useEffect(() => {
    if (!lit || calm.current) { [pink, cyan].forEach((v) => v.setValue(lit ? 1 : OFF)); return; }
    const on = (v: Animated.Value, slow: number) => Animated.sequence(
      ([[0.9, 180], [0.2, 90], [0.35, 380], [1, 90]] as const).map(([toValue, ms]) => Animated.timing(v, { toValue, duration: ms * slow, useNativeDriver: true })));
    const a = Animated.parallel([on(pink, 1), on(cyan, 1.4)]);
    a.start();
    return () => a.stop();
  }, [lit, pink, cyan]);
  const [look] = useState<Look>(() => ({ bg: NEON.wall, ink: NEON.ink, muted: NEON.muted, accent: NEON.ink, neon: { pink, cyan } }));
  return look;
}
