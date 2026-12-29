import React, { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Svg, { ClipPath, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { C } from '../theme';
import type { Friend, Photo } from '../data';
import { birthLayout } from '../birthdayGL';
import { BirthdayNumber } from './BirthdayNumber';
import { DIGITS, glyph, H, TOP } from './DayNumber';

const GAP = 36; // 文字の間
const DOT = 126; // 点の大きさ
const MIN_W = 1500; // 「1.1」のように短い日も、数字が高くなりすぎないようにする最低の幅

/** 誕生日（4.12）を1本の形にしたもの。左端が0、上端が -TOP、W=幅 */
export function birthShape(month: number, day: number) {
  let x = 0, d = '';
  const items: { n: number; x: number }[] = []; // 1文字ずつの場所（n=10 は点）
  const put = (n: number) => { const g = DIGITS[n]; items.push({ n, x: x - g.l }); d += glyph(g.d, x - g.l); x += g.r - g.l + GAP; };
  [...String(month)].forEach((c) => put(+c));
  d += `M${x} ${-DOT}H${x + DOT}V0H${x}Z`;
  items.push({ n: 10, x });
  x += DOT + GAP;
  [...String(day)].forEach((c) => put(+c));
  return { d, items, W: x - GAP };
}

/** 高さ tall のときの、誕生日の幅 */
export const birthWidth = (month: number, day: number, tall: number) => (birthShape(month, day).W * tall) / H;

/**
 * 写真（なければその人の色）と、そのふちに重なる大きな誕生日（4.12）。プロフィールとチャットのカードで使う。
 * 数字は、写真の上では白。写真の外では数字の中に写真の続きが見える（写真を下にのばして、数字の形の穴があいた白い板を重ねる）。
 * width=全体の幅、photo=写真の高さ、num=数字の大きさ（左から pad あけて幅 fit に合わせるか、右から pad あけて高さ tall にする）
 */
export function BirthPhoto({ f, id, width, photo, pad, num, top = 0, shine }:
  { f: Friend; id: string; width: number; photo: number; pad: number; num: { fit: number } | { tall: number }; top?: number; /** 今日が誕生日なら、数字を風船にする。映す写真 */ shine?: Photo[] }) {
  const has = f.month > 0;
  const [up, setUp] = useState(false); // 風船が出ている間は、下の平らな数字を消す
  const { d, W } = has ? birthShape(f.month, f.day) : { d: '', W: 1 };
  const k = 'fit' in num ? num.fit / Math.max(W, MIN_W) : num.tall / H; // 数字の形の 1 が何ピクセルか
  const half = has ? Math.round((H * k) / 2) : 0;
  const all = photo + half;
  const x = 'fit' in num ? pad : width - pad - W * k;
  // 数字の形の座標で、写真のふちは y=0 から TOP - H/2 だけ上
  const edge = -TOP + H / 2;
  const [l, r] = [-x / k - 9, (width - x) / k + 9];
  return (
    <View style={{ width, height: all }}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: f.color }]}>
        {f.photo ? <Image source={{ uri: f.photo }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityLabel={`${f.name}の写真`} />
          : <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.25)' }]} />}
      </View>
      <View style={StyleSheet.absoluteFill} accessible={has} accessibilityRole="text" accessibilityLabel={has ? `誕生日は${f.month}月${f.day}日` : undefined}>
        <Svg width={width} height={all} viewBox={`0 0 ${width} ${all}`}>
          <Defs>
            <LinearGradient id={`${id}_g`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#000" stopOpacity={top} />
              <Stop offset={(photo * 0.35) / all} stopColor="#000" stopOpacity={top ? 0 : 0.15} />
              <Stop offset={(photo * 0.5) / all} stopColor="#000" stopOpacity={top ? 0 : 0.35} />
              <Stop offset={(photo * 0.78) / all} stopColor="#000" stopOpacity="0.45" />
              <Stop offset="1" stopColor="#000" stopOpacity="0.45" />
            </LinearGradient>
            <ClipPath id={`${id}_up`}><Rect x={l} y={-TOP} width={r - l} height={H / 2} /></ClipPath>
            <ClipPath id={`${id}_low`}><Rect x={l} y={edge} width={r - l} height={H} /></ClipPath>
          </Defs>
          {/* 明るい写真でも、上のボタンと名前と数字が読めるように暗くする */}
          {f.photo && <Rect width={width} height={all} fill={`url(#${id}_g)`} />}
          {has && (
            <G transform={`translate(${x} ${photo - edge * k}) scale(${k})`}>
              <G clipPath={`url(#${id}_up)`}><Path d={up ? '' : d} fill="#fff" /></G>
              <G clipPath={`url(#${id}_low)`}><Path d={`M${l} ${-TOP - 9}V${H}H${r}V${-TOP - 9}Z${up ? '' : d}`} fill={C.bg} fillRule="evenodd" /></G>
            </G>
          )}
        </Svg>
      </View>
      {has && shine && (
        <View style={{ position: 'absolute', left: x, top: photo - half, width: W * k }}>
          <BirthdayNumber kind="balloon" layout={birthLayout(f.month, f.day)} photos={shine} color={f.color} flat={1} active label={`今日が${f.name}の誕生日。${f.month}月${f.day}日の風船。押すと割れて、またふくらみます`} onReady={setUp} />
        </View>
      )}
    </View>
  );
}
