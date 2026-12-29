import React from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { type Friend, type LinkRecord, shortDate } from '../data';
import { C } from '../theme';
import { birthShape } from './BirthPhoto';
import { H, TOP } from './DayNumber';
import { PhotoView } from './ui';

/** 寄せ書きの1枚（プリントした写真）の大きさ */
export function useCard() {
  const { width, height } = useWindowDimensions();
  const w = Math.min(width - 56, 360, (height - 330) * 0.75);
  return { width: w, height: w / 0.75 };
}

/** 写真の表 */
export function CardFront({ shot }: { shot: LinkRecord }) {
  return (
    <View style={s.card}>
      <View style={{ flex: 1, overflow: 'hidden' }}><PhotoView photo={shot.photo!} /></View>
      <Text style={s.date}>{shortDate(shot.dayOffset)}</Text>
    </View>
  );
}

/** 写真のうら。children=言葉（書くときは入力欄）、下に書いた人の名前と誕生日の数字 */
export function CardBack({ from, name, children }: { from?: Friend; name: string; children: React.ReactNode }) {
  const shape = from?.month ? birthShape(from.month, from.day) : null;
  return (
    <View style={[s.card, { padding: 22 }]}>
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
  date: { color: C.muted, fontSize: 13, fontWeight: '700', paddingTop: 8 },
});
