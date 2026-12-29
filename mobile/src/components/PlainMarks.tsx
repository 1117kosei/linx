import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { birthShape } from './BirthPhoto';
import { H, TOP } from './DayNumber';

/** 写真の上の数字1つ。key=投稿と人、who=人、x, y=まん中の場所、size=高さ、w=幅、rot=かたむき（ラジアン） */
export type Mark = { key: string; who: string; month: number; day: number; x: number; y: number; w: number; size: number; rot: number };
/** still=指で動かしている間（ふくらむ動きをつけない） */
export type MarksProps = { marks: Mark[]; w: number; h: number; still: boolean };

/** 透ける白い数字。アプリ版と、ガラスを描けないブラウザで使う。Web版のガラスは BirthMarks.web.tsx */
export function PlainMarks({ marks }: MarksProps) {
  return <View pointerEvents="none" style={StyleSheet.absoluteFill}>{marks.map((m) => <One key={m.key} m={m} />)}</View>;
}

function One({ m }: { m: Mark }) {
  const { d, W } = birthShape(m.month, m.day);
  const grow = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.spring(grow, { toValue: 1, useNativeDriver: true, bounciness: 14 }).start(); }, [grow]);
  const pad = 40, k = m.size / H; // ふちの線がはみ出す分
  return (
    <Animated.View style={{ position: 'absolute', left: m.x - m.w / 2 - pad * k, top: m.y - m.size / 2 - pad * k, transform: [{ rotate: `${m.rot}rad` }, { scale: grow }] }}>
      <Svg width={(W + pad * 2) * k} height={(H + pad * 2) * k} viewBox={`${-pad} ${-TOP - pad} ${W + pad * 2} ${H + pad * 2}`}>
        <Defs>
          <LinearGradient id="rim" x1="0" y1="0" x2="0.3" y2="1">
            <Stop offset="0" stopColor="#fff" stopOpacity="0.95" /><Stop offset="0.6" stopColor="#fff" stopOpacity="0.35" /><Stop offset="1" stopColor="#fff" stopOpacity="0.6" />
          </LinearGradient>
        </Defs>
        <Path d={d} fill="none" stroke="#000" strokeOpacity={0.16} strokeWidth={56} strokeLinejoin="round" />
        <Path d={d} fill="#fff" fillOpacity={0.42} stroke="url(#rim)" strokeWidth={22} strokeLinejoin="round" />
      </Svg>
    </Animated.View>
  );
}
