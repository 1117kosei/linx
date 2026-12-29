import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Photo, Post } from '../data';
import { useStore } from '../store';
import { fx } from '../fx';
import { C } from '../theme';
import { useLook } from '../look';
import { BirthReact } from './BirthReact';
import { cellsOf, type Sheet } from '../photoSheets';
import { Together, togetherRatio } from './ui';

const RATIO = 0.8; // 全体の形（幅÷高さ）
const PRINT = 0.7; // 手前の1枚の幅（全体の幅を1として）
const EDGE = 9, FOOT = 30; // 写真のまわりの白いふちと、名前の入る下の白い所
/** 置く場所: まん中の x・y（0〜1）、かたむき、大きさ。0番が手前の1枚で、あとは番号の小さいほうが上に重なる */
const SLOTS: [number, number, number, number][] = [
  [0.5, 0.5, -2, 1], [0.22, 0.15, -7, 0.8], [0.79, 0.85, -6, 0.8], [0.78, 0.13, 6, 0.8], [0.2, 0.87, 5, 0.8],
  [0.03, 0.51, 8, 0.8], [0.97, 0.49, -7, 0.8], [0.5, 0.03, -3, 0.8], [0.5, 0.97, 3, 0.8], [0.5, 0.24, 2, 0.8],
];

/** 何枚かまとめた投稿。リンクの写真をプリントのようにちらして並べる。押した写真が手前に来て、手前の写真を押すと次の写真に入れかわる */
export function AlbumScatter({ post, own, hidden }: { post: Post; own: boolean; hidden?: boolean }) {
  const st = useStore();
  const { neon, bg } = useLook();
  const pages = post.album!;
  const [w, setW] = useState(0);
  // どの場所にどの写真があるか（0番=手前）
  const [order, setOrder] = useState(() => pages.map((_, k) => k));
  const now = useMemo(() => (order.length === pages.length ? order : pages.map((_, k) => k)), [order, pages]);
  const next = useRef(0);
  const press = (k: number) => {
    if (pages.length < 2) return;
    fx.tap();
    let to = k;
    if (now[0] === k) { next.current = (k + 1) % pages.length; to = next.current; }
    const at = now.indexOf(to), o = [...now];
    [o[0], o[at]] = [o[at], o[0]];
    setOrder(o);
  };
  // 上に貼った数字のガラスの中に見える、写真の置き方（奥から順）
  const pile = useCallback((wide: number): Sheet[] => [
    { x: wide / 2, y: wide / RATIO / 2, w: wide, h: wide / RATIO, rot: 0, k: 1, bg: neon ? bg : C.surface2, cells: [] },
    ...[...now.keys()].reverse().map((slot): Sheet => {
      const { photo } = pages[now[slot]], { ph, ratio, ...size } = printOf(photo, wide), [x, y, r, k] = SLOTS[slot % SLOTS.length];
      return { x: x * wide, y: (y * wide) / RATIO, w: size.wide, h: size.high, rot: (r * Math.PI) / 180, k, bg: '#fff', cells: cellsOf(photo, ph * ratio, EDGE, EDGE) };
    }),
  ], [pages, now, neon, bg]);
  return (
    <BirthReact post={post} pile={pile} own={own} hidden={hidden || !!neon} still>
      <View style={{ width: '100%', aspectRatio: RATIO, overflow: 'hidden', backgroundColor: neon ? bg : C.surface2 }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        {w > 0 && pages.map((p, k) => (
          <Print key={k} photo={p.photo} name={st.names(p.with)} slot={now.indexOf(k)} w={w} glow={neon?.season.left} onPress={() => press(k)} />
        ))}
      </View>
    </BirthReact>
  );
}

/** プリント1枚の大きさ。写真は切らずに見せる（人数で形が違う）。縦に長いものは、高さをそろえて幅をせまくする */
function printOf(photo: Photo, w: number) {
  const ratio = togetherRatio(photo), full = w * PRINT - EDGE * 2, ph = Math.min(full / ratio, full * 0.86);
  return { ratio, ph, wide: ph * ratio + EDGE * 2, high: ph + EDGE + FOOT };
}

function Print({ photo, name, slot, w, glow, onPress }: { photo: Photo; name: string; slot: number; w: number; glow?: string; onPress: () => void }) {
  const { wide, high } = printOf(photo, w);
  const [x, y, r, k] = SLOTS[slot % SLOTS.length];
  const at = useRef(new Animated.ValueXY({ x, y })).current, rot = useRef(new Animated.Value(r)).current, size = useRef(new Animated.Value(k)).current;
  const calm = useRef(false); // 「視差効果を減らす」の設定
  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then((v) => { calm.current = v; }).catch(() => {}); }, []);
  useEffect(() => {
    if (calm.current) { at.setValue({ x, y }); rot.setValue(r); size.setValue(k); return; }
    const how = { useNativeDriver: true, bounciness: 5, speed: 11 };
    Animated.parallel([Animated.spring(at, { toValue: { x, y }, ...how }), Animated.spring(rot, { toValue: r, ...how }), Animated.spring(size, { toValue: k, ...how })]).start();
  }, [x, y, r, k, at, rot, size]);
  return (
    <Animated.View style={{ position: 'absolute', left: -wide / 2, top: -high / 2, width: wide, height: high, zIndex: slot === 0 ? 99 : SLOTS.length - slot,
      transform: [{ translateX: Animated.multiply(at.x, w) }, { translateY: Animated.multiply(at.y, w / RATIO) }, { rotate: rot.interpolate({ inputRange: [-90, 90], outputRange: ['-90deg', '90deg'] }) }, { scale: size }] }}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${name}との写真。押すと${slot ? '手前に来る' : '次の写真'}`}
        style={[s.paper, { boxShadow: glow ? `0 0 10px ${glow}, 0 0 26px ${glow}88` : '0 2px 4px rgba(0,0,0,.14), 0 10px 22px rgba(0,0,0,.18)' }]}>
        <Together photo={photo} />
        <Text style={s.name} numberOfLines={1}>{name}</Text>
      </Pressable>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  paper: { flex: 1, backgroundColor: '#fff', padding: EDGE, paddingBottom: 0 },
  name: { color: '#111', fontSize: 13, fontWeight: '700', lineHeight: FOOT },
});
