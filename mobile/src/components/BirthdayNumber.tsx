import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { BOX, DOWN, type Kind, type Layout, POP, SIDE, UP } from '../birthdayGL';
import type { Photo } from '../data';
import { localUri } from '../localPhoto';
import { fx } from '../fx';
import { BirthdayCanvas } from './BirthdayCanvas';
import { H } from './DayNumber';
import { srcOf } from './Neon';

/** 友達（か自分）の誕生日の数字。風船（押すと割れて、少しあとに onPress）、ろうそく（押すとすぐ onPress）。描く用意ができるまで（と、描けないスマホでは）children のふつうの数字を出しておく */
export function BirthdayNumber({ kind, layout, flat, photos, color, lit = 0, out = false, wind = 0, active, label, onPress, onReady, children }: {
  kind: Kind; layout: Layout; flat?: number; photos: Photo[]; color: string; lit?: number; out?: boolean; wind?: number; active: boolean; label: string; onPress?: () => void; /** 描けるようになった */ onReady?: (v: boolean) => void; children?: React.ReactNode;
}) {
  const { W } = layout, high = (BOX * H) / W;
  const [ready, setReady] = useState(false);
  const [pop, setPop] = useState<{ x: number; n: number }>();
  const wide = useRef(1);
  const wait = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (wait.current) clearTimeout(wait.current); }, []);
  const uris = useUris(kind === 'balloon' ? photos : NONE);
  const pct = (v: number) => `${v * 100}%` as const;
  return (
    <View style={{ width: '100%', aspectRatio: W / H }} onLayout={(e) => { wide.current = e.nativeEvent.layout.width || 1; }}>
      <View style={[StyleSheet.absoluteFill, { opacity: ready ? 0 : 1 }]} aria-hidden={ready} pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>{children}</View>
      <View pointerEvents="none" style={{ position: 'absolute', left: pct(-SIDE / BOX), right: pct(-SIDE / BOX), top: pct(-UP / high), bottom: pct(-DOWN / high) }}>
        {uris && <BirthdayCanvas kind={kind} layout={layout} flat={flat} photos={uris} color={color} lit={lit} out={out} wind={wind} active={active} pop={pop} onReady={() => { setReady(true); onReady?.(true); }} />}
      </View>
      <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel={label}
        onPress={(e) => {
          if (kind === 'candle' || !ready) { onPress?.(); return; }
          if (wait.current) return;
          fx.pop();
          const x = (e.nativeEvent.locationX || 0) / wide.current;
          setPop((p) => ({ x, n: (p?.n ?? 0) + 1 }));
          wait.current = setTimeout(() => { wait.current = null; onPress?.(); }, POP * 1000);
        }} />
    </View>
  );
}

const NONE: Photo[] = [];
/** 写真の場所。1枚の中に何人もいる写真は、1人目と2人目 */
function useUris(photos: Photo[]) {
  const flat = photos.flatMap((p) => (p.kind === 'composite' ? p.parts : [p])).map(srcOf).filter((x) => !!x).slice(0, 2);
  const key = JSON.stringify(flat);
  const [uris, setUris] = useState<string[] | null>(null);
  useEffect(() => {
    let on = true;
    Promise.all((JSON.parse(key) as typeof flat).map((s) => localUri(s!))).then((x) => { if (on) setUris(x); }).catch(() => { if (on) setUris([]); });
    return () => { on = false; };
  }, [key]);
  return uris;
}
