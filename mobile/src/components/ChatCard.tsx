import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { C } from '../theme';
import { fx } from '../fx';
import type { Friend } from '../data';
import { BirthPhoto, birthWidth } from './BirthPhoto';

const PHOTO = 80; // 写真の部分の高さ
const PAPER = 42; // 白い部分の高さ（次のカードに隠れないところ）
const UNDER = 26; // 次のカードの下にもぐる分
const NUM = 58; // 誕生日の高さ

/**
 * チャット一覧の重なるカード。プロフィールと同じで、写真（なければその人の色）のふちに誕生日を重ね、写真の上は白、外は数字の中に写真の続きが見える。
 * width はカードの幅。f がなければグループ（誕生日のかわりに right を出す）
 */
export function ChatCard({ f, id, name, count, text, right, first, width, onPress, poke }:
  { f?: Friend; id: string; name: string; count?: number; text: string; right?: React.ReactNode; first: boolean; width: number; onPress: () => void;
    /** 写真の右上に置く「つつく」ボタン */ poke?: React.ReactNode }) {
  const gid = `card_${id.replace(/[^a-z0-9]/gi, '')}`;
  // ボタンの中にボタンは置けないので、「つつく」はカードの上に重ねる
  return (
    <View style={!first && { marginTop: -UNDER }}>
      <Pressable onPress={() => { fx.tap(); onPress(); }} style={({ pressed }) => [s.card, pressed && { transform: [{ translateY: -6 }] }]}
        accessibilityRole="button" accessibilityLabel={`${name}とのチャット。${text}`}>
        <View style={s.photo}>
          {f ? <BirthPhoto f={f} id={gid} width={width} photo={PHOTO} pad={18} num={{ tall: NUM }} /> : <View style={{ height: PHOTO, backgroundColor: C.ink }} />}
        </View>
        <View style={s.row}>
          <View style={{ flex: 1 }}>
            <Text style={s.name} numberOfLines={1}>{name}{count ? <Text style={s.count}> {count}</Text> : null}</Text>
            <Text style={s.text} numberOfLines={1}>{text}</Text>
          </View>
          {f ? f.month > 0 && <View style={{ width: birthWidth(f.month, f.day, NUM) }} /> : right}
        </View>
      </Pressable>
      {poke && <View pointerEvents="box-none" style={s.poke}>{poke}</View>}
    </View>
  );
}

const s = StyleSheet.create({
  card: { height: PHOTO + PAPER + UNDER, borderRadius: 24, backgroundColor: C.bg, boxShadow: '0 -2px 12px rgba(0,0,0,0.18)' },
  photo: { borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden' },
  poke: { position: 'absolute', top: 10, right: 12 },
  // 写真のふちが、数字のちょうどまん中に来る
  row: { position: 'absolute', left: 18, right: 18, top: PHOTO - NUM / 2, height: NUM, flexDirection: 'row', gap: 14 },
  name: { color: '#fff', fontSize: 23, lineHeight: 28, height: NUM / 2, marginTop: -4, marginBottom: 4, fontWeight: '800' },
  count: { fontSize: 15, fontWeight: '600' },
  text: { color: C.ink, fontSize: 14, lineHeight: 20, marginTop: 5 },
});
