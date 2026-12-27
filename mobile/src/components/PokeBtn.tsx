import React from 'react';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import type { Friend } from '../data';
import { useStore, type PokeWhy } from '../store';
import { C } from '../theme';
import { fx } from '../fx';

const LABEL: Record<PokeWhy, string> = { done: 'つつきました', posted: '今日は撮った', rest: 'お休み中', night: '7時から' };
const WHY: Record<PokeWhy, (name: string) => string> = {
  done: (n) => `${n}は今日もうつつきました（1日1回まで）`,
  posted: (n) => `${n}は今日もう撮りました`,
  rest: (n) => `${n}は今日はつつかれ休みです`,
  night: () => '夜はつつけません。朝7時からつつけます',
};

/** 友達を「つつく」ボタン。つつけないときは理由を書いて、押すとくわしく出す。photo=写真の上に置く */
export function PokeBtn({ f, photo, style }: { f: Friend; photo?: boolean; style?: ViewStyle }) {
  const st = useStore();
  const why = st.pokeWhy(f.id);
  if (why === undefined) return null; // まだわからない（サーバーに聞けていない）
  const press = () => {
    if (why) { fx.tap(); st.show(WHY[why](f.name)); return; }
    fx.pop();
    st.poke(f.id);
  };
  return (
    <Pressable onPress={press} hitSlop={8} accessibilityRole="button" accessibilityLabel={why ? `${f.name}はつつけません。${LABEL[why]}` : `${f.name}をつつく`}
      style={({ pressed }) => [s.btn, why ? (photo ? s.dim : s.off) : photo ? s.white : s.black, style, pressed && { transform: [{ scale: 0.92 }] }]}>
      <Text numberOfLines={1} style={[s.text, { color: why ? (photo ? '#fff' : C.muted) : photo ? C.ink : '#fff' }]}>{why ? LABEL[why] : 'つつく'}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  btn: { height: 32, borderRadius: 16, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  white: { backgroundColor: '#fff' },
  black: { backgroundColor: C.ink },
  dim: { backgroundColor: 'rgba(0,0,0,0.35)' },
  off: { backgroundColor: C.surface2 },
  text: { fontSize: 13, fontWeight: '800' },
});
