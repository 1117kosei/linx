import React, { useEffect, useRef } from 'react';
import { Animated, Easing, View } from 'react-native';
import { useStore } from '../store';
import { C } from '../theme';
import { daysUntil, Friend } from '../data';
import { Avatar } from './ui';

/** その人との輪の数: 会ってリンクした回数で 1〜3重。遠隔リンクだけなら点線、誕生日当日は金の輪 */
export function useRingKind(f: Friend): { kind: 'none' | 'solid' | 'remote' | 'birthday'; n: number } {
  const st = useStore();
  if (f.id === 'me') return { kind: 'none', n: 0 };
  if (daysUntil(f.month, f.day) === 0) return { kind: 'birthday', n: 1 };
  const c = st.history(f.id).length;
  if (c >= 15) return { kind: 'solid', n: 3 };
  if (c >= 5) return { kind: 'solid', n: 2 };
  if (c >= 1) return { kind: 'solid', n: 1 };
  if (st.posts.some((p) => p.remote && (p.with.includes(f.id) || p.from === f.id))) return { kind: 'remote', n: 1 };
  return { kind: 'none', n: 0 };
}

/**
 * アイコンのまわりの輪（アプリ全体のしるし）。
 * たくさんリンクした人ほど輪が重なる。遠隔リンクだけの人は点線。誕生日の人は金の輪がゆっくり回る
 */
export function LinkAvatar({ f, size = 40 }: { f: Friend; size?: number }) {
  const { kind, n } = useRingKind(f);
  const gap = Math.max(2, size * 0.07);
  const bw = Math.max(1.5, size * 0.05);
  const pad = kind === 'none' ? 0 : gap + bw + (n - 1) * (gap * 0.8 + bw * 0.8);
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (kind !== 'birthday') return;
    const a = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 6000, easing: Easing.linear, useNativeDriver: true }));
    a.start();
    return () => a.stop();
  }, [kind, spin]);
  const W = size + pad * 2;
  return (
    <View style={{ width: W, height: W, alignItems: 'center', justifyContent: 'center' }}>
      {kind === 'birthday' ? (
        <Animated.View style={{ position: 'absolute', width: W, height: W, borderRadius: W / 2, borderWidth: bw * 1.3, borderColor: C.gold, borderStyle: 'dotted',
          transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }} />
      ) : (
        Array.from({ length: n }, (_, i) => {
          const d = W - i * (gap * 0.8 + bw * 0.8) * 2;
          return (
            <View key={i} style={{ position: 'absolute', width: d, height: d, borderRadius: d / 2, borderWidth: bw, borderColor: C.accent,
              borderStyle: kind === 'remote' ? 'dashed' : 'solid', opacity: n > 1 ? 1 - (n - 1 - i) * 0.3 : 1 }} />
          );
        })
      )}
      <Avatar f={f} size={size} />
    </View>
  );
}
