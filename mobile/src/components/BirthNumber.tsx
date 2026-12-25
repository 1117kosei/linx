import React from 'react';
import { View } from 'react-native';
import Svg, { ClipPath, Defs, G, Path, Rect } from 'react-native-svg';
import { C } from '../theme';
import { DIGITS, glyph, H, TOP } from './DayNumber';

const GAP = 36; // 文字の間
const DOT = 126; // 点の大きさ
const MIN_W = 1500; // 「1.1」のように短い日も、数字が高くなりすぎないようにする最低の幅

function shape(month: number, day: number, min: number) {
  let x = 0, d = '';
  const put = (n: number) => { const g = DIGITS[n]; d += glyph(g.d, x - g.l); x += g.r - g.l + GAP; };
  [...String(month)].forEach((c) => put(+c));
  d += `M${x} ${-DOT}H${x + DOT}V0H${x}Z`;
  x += DOT + GAP;
  [...String(day)].forEach((c) => put(+c));
  return { d, W: Math.max(x - GAP, min) };
}

/**
 * プロフィールの大きな誕生日（4.12）。写真のすぐ下に置くと、上半分が写真に重なって白、下半分が黒になる。
 * 親の幅いっぱいに広がる。height があれば、その高さで文字の幅だけ取る（チャットのカード。置く場所は親が決める）
 */
export function BirthNumber({ id, month, day, height }: { id: string; month: number; day: number; height?: number }) {
  const { d, W } = shape(month, day, height ? 0 : MIN_W);
  const half = H / 2;
  return (
    <View style={height ? { height, width: (height * W) / H } : { width: '100%', aspectRatio: W / H, marginTop: `${-(half / W) * 100}%` }}
      accessible accessibilityRole="text" accessibilityLabel={`誕生日は${month}月${day}日`}>
      <Svg width="100%" height="100%" viewBox={`0 ${-TOP} ${W} ${H}`}>
        <Defs>
          <ClipPath id={`${id}_up`}><Rect x={0} y={-TOP} width={W} height={half} /></ClipPath>
          <ClipPath id={`${id}_low`}><Rect x={0} y={-TOP + half} width={W} height={half} /></ClipPath>
        </Defs>
        <G clipPath={`url(#${id}_up)`}><Path d={d} fill="#fff" /></G>
        <G clipPath={`url(#${id}_low)`}><Path d={d} fill={C.ink} /></G>
      </Svg>
    </View>
  );
}
