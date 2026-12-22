import React, { createContext, useContext, useRef } from 'react';
import { Animated, Pressable, StyleSheet } from 'react-native';
import { C } from './theme';
import { fx } from './fx';

export type Tab = 'today' | 'sky' | 'chat' | 'me';
export type Page = { kind: 'calendar' } | { kind: 'memories'; id: string } | { kind: 'chat'; id: string } | { kind: 'annivs' } | { kind: 'friends' } | { kind: 'addFriend' } | { kind: 'notifs' } | { kind: 'profile'; id: string } | { kind: 'editProfile' } | { kind: 'remote'; id: string };

export type Nav = { tab: Tab; setTab: (t: Tab) => void; open: (p: Page) => void; back: () => void; openLink: () => void };
export const NavCtx = createContext<Nav | null>(null);
export const useNav = () => {
  const n = useContext(NavCtx);
  if (!n) throw new Error('NavCtx がありません');
  return n;
};

/** B案: ふだんは離れた2つの輪、押すとカチッとはまる */
export function PostButton({ onPress, small }: { onPress: () => void; small?: boolean }) {
  const v = useRef(new Animated.Value(0)).current;
  const to = (x: number) => Animated.spring(v, { toValue: x, useNativeDriver: true, speed: 40, bounciness: 14 }).start();
  const left = v.interpolate({ inputRange: [0, 1], outputRange: [-11, -5.5] });
  const right = v.interpolate({ inputRange: [0, 1], outputRange: [11, 5.5] });
  const w = small ? 56 : 68, h = small ? 56 : 52;
  return (
    <Pressable
      onPressIn={() => { fx.tap(); to(1); }}
      onPressOut={() => to(0)}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="リンクして今日を撮る"
      style={[s.post, { width: w, height: h, borderRadius: h / 2 }, !small && { transform: [{ translateY: -6 }] }]}
    >
      <Animated.View style={[s.ring, { borderColor: '#fff', transform: [{ translateX: left }] }]} />
      <Animated.View style={[s.ring, { borderColor: C.navy, transform: [{ translateX: right }] }]} />
    </Pressable>
  );
}


const s = StyleSheet.create({
  post: {
    backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center',
    shadowColor: C.accent, shadowOpacity: 0.4, shadowRadius: 10, shadowOffset: { width: 0, height: 6 }, elevation: 6,
  },
  ring: { position: 'absolute', width: 18, height: 18, borderRadius: 9, borderWidth: 3 },
});
