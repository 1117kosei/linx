import React, { useEffect, useRef, useState } from 'react';
import Svg, { G, Path } from 'react-native-svg';
import { C } from '../theme';

const HAND = ['M18 11v-1a2 2 0 0 0-4 0M14 10V9a2 2 0 0 0-4 0v1M10 9.5V4a2 2 0 0 0-4 0v10', 'M18 11a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15'];
const R = 38; // 112×112 の中の丸の半径（中心も 38,38。右下に指が入る）
const round = { strokeLinejoin: 'round', strokeLinecap: 'round' } as const;

/** 右下が depth だけへこんだ丸（マイナスなら、ぷくっとふくらむ） */
function dented(depth: number) {
  let d = '';
  for (let i = 0; i < 120; i++) {
    const t = (i / 120) * 2 * Math.PI, k = Math.atan2(Math.sin(t - Math.PI / 4), Math.cos(t - Math.PI / 4));
    const r = R * (1 - depth * Math.exp(-((k / 0.46) ** 2)));
    d += `${i ? 'L' : 'M'}${(R + r * Math.cos(t)).toFixed(1)} ${(R + r * Math.sin(t)).toFixed(1)}`;
  }
  return `${d}Z`;
}

/** to へ、ばねのように近づく */
function useSpring(to: number) {
  const [x, setX] = useState(to);
  const at = useRef({ x: to, v: 0 });
  useEffect(() => {
    const m = at.current;
    if (m.x === to) return;
    let last = 0, raf = 0;
    const tick = (now: number) => {
      let dt = last ? Math.min(now - last, 40) / 1000 : 0.016; last = now;
      for (; dt > 0; dt -= 0.004) { const h = Math.min(dt, 0.004); m.v += ((to - m.x) * 700 - m.v * 22) * h; m.x += m.v * h; }
      const rest = Math.abs(to - m.x) < 0.003 && Math.abs(m.v) < 0.03;
      if (rest) { m.x = to; m.v = 0; }
      setX(m.x);
      if (!rest) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to]);
  return x;
}

/** 指につつかれて、ぷにっとへこむ丸。off（つつけない）は指が離れて、丸にもどる */
export function PokeShape({ size, off, down }: { size: number; off: boolean; down: boolean }) {
  const depth = useSpring(down ? 0.6 : off ? 0 : 0.26);
  const tip = R + (R * (1 - depth) + (off ? 3 : 6)) * Math.SQRT1_2;
  return (
    <Svg width={size} height={size} viewBox="0 0 112 112">
      <Path d={dented(depth)} fill={off ? '#D9D9D6' : C.ink} />
      <G transform={`translate(${tip} ${tip}) rotate(-45) scale(1.95) translate(-8 -2)`}>
        {HAND.map((d) => <Path key={d} d={d} stroke={C.bg} strokeWidth={6} fill={C.bg} {...round} />)}
        {HAND.map((d) => <Path key={`${d}k`} d={d} stroke={off ? '#BDBDBA' : C.ink} strokeWidth={2.3} fill="none" {...round} />)}
      </G>
    </Svg>
  );
}
