import React, { useEffect, useRef, useState } from 'react';
import { Pressable } from 'react-native';
import type { Friend } from '../data';
import { useStore, type PokeWhy } from '../store';
import { fx } from '../fx';
import { PokeShape } from './PokeShape';

const WHY: Record<PokeWhy, (name: string) => string> = {
  done: (n) => `${n}は今日もうつつきました（1日1回まで）`,
  posted: (n) => `${n}は今日もう撮りました`,
  rest: (n) => `${n}は今日はつつかれ休みです`,
  night: () => '夜はつつけません。朝7時からつつけます',
};

/** チャット右上、電話の横の「つつく」ボタン。押すと丸がぷにっとへこむ。つつけないときは灰色で、押すと理由を出す */
export function PokeBtn({ f }: { f: Friend }) {
  const st = useStore();
  const why = st.pokeWhy(f.id);
  const [down, setDown] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  if (why === undefined) return null; // まだわからない（サーバーに聞けていない）
  // すばやく押しても、へこむのが見えてからもどる
  const up = () => { clearTimeout(timer.current); timer.current = setTimeout(() => setDown(false), 160); };
  const press = () => {
    if (why) { st.show(WHY[why](f.name)); return; }
    fx.pop();
    st.poke(f.id);
  };
  return (
    <Pressable onPressIn={() => { clearTimeout(timer.current); setDown(true); }} onPressOut={up} onPress={press} hitSlop={6}
      accessibilityRole="button" accessibilityLabel={why ? WHY[why](f.name) : `${f.name}をつつく`}>
      <PokeShape size={47} off={!!why} down={down} />
    </Pressable>
  );
}
