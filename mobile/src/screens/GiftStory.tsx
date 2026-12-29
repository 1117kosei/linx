import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Svg, { Path } from 'react-native-svg';
import type { Friend, Photo, Wish } from '../data';
import { useStore } from '../store';
import { fx } from '../fx';
import { C } from '../theme';
import type { Frame } from '../components/BirthdayNumber';
import { CardBack } from '../components/WishCard';
import { Together, togetherRatio } from '../components/ui';

/** 1枚。photo がなければ、言葉だけのカード */
type Item = { key: string; wish: Wish; photo?: Photo };
type Spot = { x: number; y: number; r: number; k: number };
const EDGE = 12, FOOT = 42;

/** 1枚の画面に全部が入るように、少しずつ重ねてちらす。k=大きくしたときを1とした大きさ */
function spots(n: number, w: number, h: number, big: number): Spot[] {
  const cols = n <= 3 ? 1 : n <= 12 ? 2 : n <= 27 ? 3 : 4, rows = Math.ceil(n / cols), cw = w / cols, ch = h / rows;
  const wide = Math.min(w * 0.74, cw * 1.1, ch * (cols === 1 ? 1.25 : 1.5));
  // 上の「閉じる」と下のボタンにかからないように、はみ出す分は中へ寄せる
  const inside = (v: number, half: number, all: number) => Math.max(half, Math.min(all - half, v));
  const wave = (i: number, s: number) => Math.sin(i * 12.9898 + s) * 0.5; // いつも同じ、ばらばらな数（-0.5〜0.5）
  return Array.from({ length: n }, (_, i) => {
    const row = Math.floor(i / cols), inRow = row === rows - 1 ? n - row * cols : cols, col = (i % cols) + (cols - inRow) / 2;
    return { x: inside((col + 0.5) * cw + wave(i, 1) * cw * 0.16, wide * 0.46, w), y: inside((row + 0.5) * ch + wave(i, 5) * ch * 0.16, wide * 0.42, h), r: wave(i, 9) * 15 || 2, k: wide / big };
  });
}

/** 自分の誕生日に届いた写真のアルバム。風船を割ると、みんなの写真が1枚の画面にちらばって出てくる。押すと大きくなり、もう一度押すと裏返って、言葉が読める */
export function GiftStory({ from: burst, onClose: close, onPost }: { /** 割れた風船の場所（画面の中）。ここから写真が飛び出す */ from?: Frame; onClose: () => void; /** 写真を「今日」にのせるページへ。のせられないときは空 */ onPost?: () => void }) {
  const st = useStore();
  const insets = useSafeAreaInsets();
  // 写真は割れた瞬間から見せて、後ろの画面だけをあとから変える
  const veil = useRef(new Animated.Value(0)).current, all = useRef(new Animated.Value(1)).current;
  useEffect(() => { Animated.timing(veil, { toValue: 1, duration: 320, delay: burst ? 120 : 0, useNativeDriver: true }).start(); }, [veil, burst]);
  const leaving = useRef(false);
  const onClose = () => { if (leaving.current) return; leaving.current = true; Animated.timing(all, { toValue: 0, duration: 200, useNativeDriver: true }).start(close); };
  const [box, setBox] = useState({ w: 0, h: 0 });
  // 開いたときの並びのまま見る（見ている間に届いても、ずれないように）。同じ人の写真が固まらないように、1人1枚ずつ順に取る
  const [items] = useState<Item[]>(() => {
    const each = (st.wishes.me ?? []).map((wish) => {
      const shots = (wish.shots ?? []).filter((x) => x.photo);
      return shots.length ? shots.map((x): Item => ({ key: `${wish.id}:${x.id}`, wish, photo: x.photo })) : [{ key: wish.id, wish }];
    });
    return Array.from({ length: Math.max(0, ...each.map((x) => x.length)) }, (_, k) => each.flatMap((x) => x[k] ?? [])).flat();
  });
  const [open, setOpen] = useState<string | null>(null);
  const [back, setBack] = useState(false);
  const [last, setLast] = useState<string | null>(null); // しまうときも、いちばん上のまま戻す
  const dim = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(dim, { toValue: open ? 1 : 0, duration: 220, useNativeDriver: true }).start(); }, [open, dim]);
  const shut = () => { fx.tap(); setOpen(null); setBack(false); };
  const press = (it: Item) => {
    if (open !== it.key) { fx.tap(); setBack(false); setOpen(it.key); setLast(it.key); return; }
    if (it.photo && !back) { fx.tap(); setBack(true); } else shut();
  };
  const big = Math.min(box.w * 0.88, 420);
  const at = box.w ? spots(items.length, box.w, box.h, big) : [];
  const now = items.find((x) => x.key === open);
  return (
    <Modal visible transparent animationType="none" onRequestClose={() => (open ? shut() : onClose())} statusBarTranslucent>
      <StatusBar style="dark" />
      <Animated.View style={{ flex: 1, paddingTop: insets.top, paddingBottom: insets.bottom + 12, overflow: 'hidden', opacity: all }}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: C.surface2, opacity: veil }]} />
        <Animated.View style={[s.head, { opacity: veil }]}>
          <Text style={{ flex: 1, color: C.ink, fontSize: 18, fontWeight: '800' }}>みんなから</Text>
          <Pressable onPress={onClose} hitSlop={14} accessibilityRole="button" accessibilityLabel="閉じる">
            <Svg width={24} height={24} viewBox="0 0 24 24"><Path d="M5 5l14 14M19 5L5 19" stroke={C.ink} strokeWidth={2} strokeLinecap="round" /></Svg>
          </Pressable>
        </Animated.View>
        <View style={{ flex: 1, zIndex: 1 }} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
          <Animated.View pointerEvents={open ? 'auto' : 'none'} style={[s.dim, { opacity: dim }]}>
            <Pressable style={{ flex: 1 }} onPress={shut} accessibilityRole="button" accessibilityLabel="アルバムに戻る" />
          </Animated.View>
          {at.length > 0 && items.map((it, i) => (
            <Print key={it.key} item={it} from={st.friend(it.wish.from)} i={i} out={burst && { ...burst, y: burst.y - insets.top - 56 }} box={box} big={big} spot={open === it.key ? { x: box.w / 2, y: box.h / 2, r: 0, k: 1 } : at[i]}
              open={open === it.key} back={open === it.key && back} z={open === it.key ? 999 : last === it.key ? 400 : i} hide={!!open && open !== it.key} onPress={() => press(it)} />
          ))}
        </View>
        <Animated.View style={{ opacity: veil, zIndex: 2 }}>
        <Text style={s.hint}>{!now ? '押すと大きくなります' : now.photo && !back ? 'もう一度押すと、裏のメッセージ' : '押すとアルバムに戻ります'}</Text>
        {onPost && (
          <Pressable onPress={() => { fx.tap(); onPost(); }} accessibilityRole="button" style={({ pressed }) => [s.post, { opacity: pressed ? 0.8 : 1 }]}>
            <Text style={{ color: '#fff', fontSize: 16, fontWeight: '800' }}>写真を今日にのせる</Text>
          </Pressable>
        )}
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

function Print({ item, from, i, out, box, big, spot, open, back, z, hide, onPress }: {
  item: Item; from?: Friend; i: number; out?: Frame; box: { w: number; h: number }; big: number; spot: Spot; open: boolean; back: boolean; z: number; hide: boolean; onPress: () => void;
}) {
  const name = from?.name ?? '友達';
  // 写真は切らずに見せる（人数で形が違う）。縦に長いものは、高さをそろえて幅をせまくする
  const ratio = item.photo ? togetherRatio(item.photo) : 1.5, ph = Math.min((big - EDGE * 2) / ratio, big * 0.86), wide = ph * ratio + EDGE * 2, high = ph + EDGE + FOOT;
  // 割れた風船の中から、全部いっぺんに飛び出してくる（場所が分からないときは、上のほうのまん中から）
  const left = spot.x < box.w / 2;
  const v = useRef({ x: new Animated.Value(out ? out.x + out.w * (left ? 0.24 : 0.74) : box.w / 2), y: new Animated.Value(out ? out.y + out.h * (0.2 + ((i * 0.37) % 0.6)) : box.h * 0.2), r: new Animated.Value(out ? (left ? -60 : 60) : 0), k: new Animated.Value(out ? spot.k * 0.18 : 0), turn: new Animated.Value(item.photo ? 0 : 1) }).current;
  const calm = useRef(false); // 「視差効果を減らす」の設定
  const first = useRef(true);
  useEffect(() => {
    let off = false;
    const move = () => {
      if (off) return;
      if (calm.current) { v.x.setValue(spot.x); v.y.setValue(spot.y); v.r.setValue(spot.r); v.k.setValue(spot.k); return; }
      const how = { useNativeDriver: true, bounciness: first.current ? 8 : 4, speed: first.current ? (out ? 9 : 7) : 13, delay: !first.current ? 0 : out ? (i % 3) * 14 : Math.min(i * 55, 900) };
      first.current = false;
      Animated.parallel([Animated.spring(v.x, { toValue: spot.x, ...how }), Animated.spring(v.y, { toValue: spot.y, ...how }), Animated.spring(v.r, { toValue: spot.r, ...how }), Animated.spring(v.k, { toValue: spot.k, ...how })]).start();
    };
    if (first.current) AccessibilityInfo.isReduceMotionEnabled().then((x) => { calm.current = x; }).catch(() => {}).finally(move); else move();
    return () => { off = true; };
  }, [spot.x, spot.y, spot.r, spot.k, i, v]);
  useEffect(() => {
    if (!item.photo) return;
    if (calm.current) { v.turn.setValue(back ? 1 : 0); return; }
    Animated.timing(v.turn, { toValue: back ? 1 : 0, duration: 420, easing: Easing.inOut(Easing.quad), useNativeDriver: true }).start();
  }, [back, item.photo, v]);
  // 裏向きの面は消す（backfaceVisibility は、中にスクロールがあると効かない）
  const face = (which: 0 | 1) => ({ opacity: v.turn.interpolate({ inputRange: [0, 0.499, 0.501, 1], outputRange: which ? [0, 0, 1, 1] : [1, 1, 0, 0] }),
    transform: [{ perspective: 1200 }, { rotateY: v.turn.interpolate({ inputRange: [0, 1], outputRange: which ? ['180deg', '360deg'] : ['0deg', '180deg'] }) }] }) as const;
  const text = item.wish.text, n = [...text].length, fontSize = n <= 24 ? 26 : n <= 60 ? 20 : n <= 110 ? 16 : 13;
  return (
    <Animated.View aria-hidden={hide} style={{ position: 'absolute', left: -wide / 2, top: -high / 2, width: wide, height: high, zIndex: z,
      transform: [{ translateX: v.x }, { translateY: v.y }, { rotate: v.r.interpolate({ inputRange: [-90, 90], outputRange: ['-90deg', '90deg'] }) }, { scale: v.k }] }}>
      {item.photo && (
        <Animated.View style={[StyleSheet.absoluteFill, s.paper, face(0)]} aria-hidden={back}>
          <Together photo={item.photo} />
          <Text style={s.name} numberOfLines={1}>{name}</Text>
        </Animated.View>
      )}
      <Animated.View style={[StyleSheet.absoluteFill, face(1)]} aria-hidden={!!item.photo && !back}>
        <CardBack from={from} name={name} tight>
          <ScrollView scrollEnabled={open} showsVerticalScrollIndicator={false}><Text style={{ color: C.ink, fontWeight: '800', fontSize, lineHeight: Math.round(fontSize * 1.42) }}>{text}</Text></ScrollView>
        </CardBack>
      </Animated.View>
      <Pressable style={StyleSheet.absoluteFill} onPress={onPress} accessibilityRole="button"
        accessibilityLabel={!open ? `${name}から届いた${item.photo ? '写真' : 'メッセージ'}。押すと大きくなる` : item.photo && !back ? `${name}との写真。押すと裏のメッセージ` : `${name}から。${text}。押すとアルバムに戻る`} />
    </Animated.View>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, height: 56, zIndex: 2 },
  dim: { position: 'absolute', left: 0, right: 0, top: -300, bottom: -300, zIndex: 500, backgroundColor: 'rgba(236,236,232,.86)' },
  paper: { backgroundColor: '#fff', padding: EDGE, paddingBottom: 0, boxShadow: '0 2px 5px rgba(0,0,0,.16), 0 14px 30px rgba(0,0,0,.18)' },
  name: { color: C.ink, fontSize: 17, fontWeight: '700', lineHeight: FOOT },
  hint: { textAlign: 'center', color: C.ink, fontSize: 14, fontWeight: '700', paddingVertical: 12, zIndex: 2 },
  post: { height: 54, marginHorizontal: 20, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: C.ink, zIndex: 2 },
});
