import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { C } from '../theme';
import { fx } from '../fx';
import type { Friend } from '../data';
import { BirthNumber } from './BirthNumber';

const PHOTO = 80; // 写真の部分の高さ
const PAPER = 42; // 白い部分の高さ（次のカードに隠れないところ）
const UNDER = 26; // 次のカードの下にもぐる分
const NUM = 58; // 誕生日の高さ

/**
 * チャット一覧の重なるカード。プロフィールと同じで、写真（なければその人の色）のふちに誕生日を重ね、写真の上は白、外は黒にする。
 * f がなければグループ（誕生日のかわりに right を出す）
 */
export function ChatCard({ f, id, name, count, text, right, first, onPress }:
  { f?: Friend; id: string; name: string; count?: number; text: string; right?: React.ReactNode; first: boolean; onPress: () => void }) {
  const gid = `card_${id.replace(/[^a-z0-9]/gi, '')}`;
  return (
    <Pressable onPress={() => { fx.tap(); onPress(); }} style={({ pressed }) => [s.card, !first && { marginTop: -UNDER }, pressed && { transform: [{ translateY: -6 }] }]}
      accessibilityRole="button" accessibilityLabel={`${name}とのチャット。${text}`}>
      <View style={[s.photo, { backgroundColor: f?.color ?? C.ink }]}>
        {f?.photo && <Image source={{ uri: f.photo }} style={StyleSheet.absoluteFill} resizeMode="cover" />}
        {f && !f.photo && <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.25)' }]} />}
        {/* 明るい写真でも、名前と数字が読めるように暗くする */}
        {f?.photo && (
          <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
            <Defs>
              <LinearGradient id={`${gid}_g`} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor="#000" stopOpacity="0.05" />
                <Stop offset="0.6" stopColor="#000" stopOpacity="0.45" />
                <Stop offset="1" stopColor="#000" stopOpacity="0.45" />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill={`url(#${gid}_g)`} />
          </Svg>
        )}
      </View>
      <View style={s.row}>
        <View style={{ flex: 1 }}>
          <Text style={s.name} numberOfLines={1}>{name}{count ? <Text style={s.count}> {count}</Text> : null}</Text>
          <Text style={s.text} numberOfLines={1}>{text}</Text>
        </View>
        {f ? f.month > 0 && <BirthNumber id={gid} month={f.month} day={f.day} height={NUM} /> : right}
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: { height: PHOTO + PAPER + UNDER, borderRadius: 24, backgroundColor: C.bg, boxShadow: '0 -2px 12px rgba(0,0,0,0.18)' },
  photo: { height: PHOTO, borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden' },
  // 写真のふちが、数字のちょうどまん中に来る
  row: { position: 'absolute', left: 18, right: 18, top: PHOTO - NUM / 2, height: NUM, flexDirection: 'row', gap: 14 },
  name: { color: '#fff', fontSize: 23, lineHeight: 28, height: NUM / 2, marginTop: -4, marginBottom: 4, fontWeight: '800' },
  count: { fontSize: 15, fontWeight: '600' },
  text: { color: C.ink, fontSize: 14, lineHeight: 20, marginTop: 5 },
});
