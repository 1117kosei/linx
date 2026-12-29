import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { Friend } from '../data';
import { C } from '../theme';
import { birthShape } from './BirthPhoto';
import { H, TOP } from './DayNumber';

/** 写真のうら。children=言葉（書くときは入力欄）、下に書いた人の名前と誕生日の数字 */
export function CardBack({ from, name, tight, children }: { from?: Friend; name: string; /** まわりの余白を小さく */ tight?: boolean; children: React.ReactNode }) {
  const shape = from?.month ? birthShape(from.month, from.day) : null;
  return (
    <View style={[s.card, { padding: tight ? 16 : 22 }]}>
      <View style={{ flex: 1 }}>{children}</View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingTop: 10 }}>
        <Text style={{ color: C.ink, fontSize: 16, fontWeight: '700' }}>{name}</Text>
        {shape && <Svg height={22} width={(22 * shape.W) / H} viewBox={`0 ${-TOP} ${shape.W} ${H}`}><Path d={shape.d} fill={C.ink} /></Svg>}
      </View>
    </View>
  );
}

/** 長い言葉ほど小さくして、1枚におさめる */
export const wishSize = (text: string) => { const n = [...text].length; const fontSize = n <= 24 ? 32 : n <= 50 ? 27 : n <= 90 ? 22 : 17; return { fontSize, lineHeight: Math.round(fontSize * 1.42) }; };

const s = StyleSheet.create({
  card: { flex: 1, backgroundColor: '#fff', padding: 12, boxShadow: '0 2px 4px rgba(0,0,0,.12), 0 18px 36px rgba(0,0,0,.16)' },
});
