import React from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useStore } from '../store';
import { C } from '../theme';
import { fx } from '../fx';

/** チャット右上の遠隔リンクボタン（電話）。why があるときは灰色で、押すと理由を出す */
export function CallBtn({ why, onPress, label }: { why: string | null; onPress: () => void; label: string }) {
  const st = useStore();
  return (
    <Pressable
      onPress={() => { if (why) { st.show(why); return; } fx.tap(); onPress(); }}
      accessibilityLabel={label}
      style={({ pressed }) => ({ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center',
        backgroundColor: why ? C.surface : C.accent, opacity: pressed ? 0.7 : 1 })}
    >
      {!why && <View pointerEvents="none" style={{ position: 'absolute', width: 46, height: 46, borderRadius: 23, borderWidth: 2, borderColor: C.accent, borderStyle: 'dashed' }} />}
      <Svg width={18} height={18} viewBox="0 0 24 24">
        <Path fill={why ? C.muted : '#fff'} d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25c1.12.37 2.33.57 3.6.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z" />
      </Svg>
    </Pressable>
  );
}
