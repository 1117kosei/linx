import React from 'react';
import { Pressable } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { Friend } from '../data';
import { useStore, type PokeWhy } from '../store';
import { C } from '../theme';
import { fx } from '../fx';

const WHY: Record<PokeWhy, (name: string) => string> = {
  done: (n) => `${n}は今日もうつつきました（1日1回まで）`,
  posted: (n) => `${n}は今日もう撮りました`,
  rest: (n) => `${n}は今日はつつかれ休みです`,
  night: () => '夜はつつけません。朝7時からつつけます',
};

/** チャット右上、電話の横の「つつく」ボタン（指）。つつけないときは灰色で、押すと理由を出す */
export function PokeBtn({ f }: { f: Friend }) {
  const st = useStore();
  const why = st.pokeWhy(f.id);
  if (why === undefined) return null; // まだわからない（サーバーに聞けていない）
  const press = () => {
    if (why) { st.show(WHY[why](f.name)); return; }
    fx.pop();
    st.poke(f.id);
  };
  const ink = { stroke: why ? C.muted : '#fff', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  return (
    <Pressable onPress={press} hitSlop={6} accessibilityRole="button" accessibilityLabel={why ? WHY[why](f.name) : `${f.name}をつつく`}
      style={({ pressed }) => ({ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: why ? C.surface : C.accent, transform: [{ scale: pressed ? 0.88 : 1 }] })}>
      <Svg width={20} height={20} viewBox="0 0 24 24">
        <Path d="M18 11v-1a2 2 0 0 0-4 0M14 10V9a2 2 0 0 0-4 0v1M10 9.5V4a2 2 0 0 0-4 0v10" {...ink} />
        <Path d="M18 11a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" {...ink} />
      </Svg>
    </Pressable>
  );
}
