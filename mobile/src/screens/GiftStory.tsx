import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Svg, { Path } from 'react-native-svg';
import { useStore } from '../store';
import { fx } from '../fx';
import { C } from '../theme';
import { CardBack, CardFront, useCard, wishSize } from '../components/WishCard';

/** 自分の誕生日に届いた寄せ書き。風船を割ると出てくる。1人ずつ、思い出の写真を順に見て、最後の1枚を裏返すと、うらに言葉がある */
export function GiftStory({ onClose, onEnd }: { onClose: () => void; /** 最後まで見た */ onEnd: () => void }) {
  const st = useStore();
  const insets = useSafeAreaInsets();
  const card = useCard();
  // 開いたときの並びのまま見る（見ている間に届いても、ずれないように）。写真を添えてくれた人から先に
  const [ws] = useState(() => [...(st.wishes.me ?? [])].sort((a, b) => Number(!!b.shots?.length) - Number(!!a.shots?.length)));
  const [at, setAt] = useState({ i: 0, k: 0 }); // i=何人目、k=何枚目（写真の枚数と同じなら、うら）
  const calm = useRef(false);
  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then((v) => { calm.current = v; }).catch(() => {}); }, []);
  const turn = useRef(new Animated.Value(0)).current; // 0=表、1=うら
  const come = useRef(new Animated.Value(0)).current; // 新しい1枚が出てくる動き
  const w = ws[at.i], shots = (w?.shots ?? []).filter((x) => x.photo), back = at.k >= shots.length;
  useEffect(() => {
    come.setValue(calm.current ? 1 : 0);
    Animated.spring(come, { toValue: 1, useNativeDriver: true, bounciness: 7, speed: 14 }).start();
  }, [at.i, come]);
  useEffect(() => {
    if (!shots.length || calm.current) { turn.setValue(back ? 1 : 0); return; }
    Animated.timing(turn, { toValue: back ? 1 : 0, duration: back ? 520 : 0, easing: Easing.inOut(Easing.quad), useNativeDriver: true }).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [back, at.i, turn]);
  if (!w) return null;
  const go = (d: number) => {
    if (d > 0) {
      fx.tap();
      if (!back) setAt({ i: at.i, k: at.k + 1 }); else if (at.i + 1 < ws.length) setAt({ i: at.i + 1, k: 0 }); else onEnd();
    } else if (at.k > 0) { fx.tap(); setAt({ i: at.i, k: at.k - 1 }); } else if (at.i > 0) { fx.tap(); setAt({ i: at.i - 1, k: 0 }); }
  };
  const from = st.friend(w.from), name = from?.name ?? '友達';
  const left = shots.length - 1 - at.k; // 下にまだある写真
  // 裏向きの面は消す（backfaceVisibility は、中にスクロールがあると効かない）
  const face = (which: 0 | 1) => ({ opacity: turn.interpolate({ inputRange: [0, 0.499, 0.501, 1], outputRange: which ? [0, 0, 1, 1] : [1, 1, 0, 0] }), transform: [{ perspective: 1200 }, { rotateY: turn.interpolate({ inputRange: [0, 1], outputRange: which ? ['180deg', '360deg'] : ['0deg', '180deg'] }) }] }) as const;
  const last = at.i === ws.length - 1;
  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <StatusBar style="dark" />
      <View style={{ flex: 1, backgroundColor: C.surface2, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 20 }}>
        <View style={{ flexDirection: 'row', gap: 4, paddingHorizontal: 12 }}>
          {ws.map((x, k) => <View key={x.id} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: C.ink, opacity: k <= at.i ? 1 : 0.18 }} />)}
        </View>
        <View style={s.head}>
          <Text style={{ flex: 1, color: C.ink, fontSize: 18, fontWeight: '800' }} numberOfLines={1}>{name}から</Text>
          <Pressable onPress={onClose} hitSlop={14} accessibilityRole="button" accessibilityLabel="閉じる">
            <Svg width={24} height={24} viewBox="0 0 24 24"><Path d="M5 5l14 14M19 5L5 19" stroke={C.ink} strokeWidth={2} strokeLinecap="round" /></Svg>
          </Pressable>
        </View>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Animated.View style={[card, { transform: [{ translateY: come.interpolate({ inputRange: [0, 1], outputRange: [60, 0] }) }, { scale: come.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) }, { rotate: at.i % 2 ? '1.5deg' : '-1.5deg' }] }]}>
            {[2, 1].filter((d) => left >= d).map((d) => <View key={d} style={[StyleSheet.absoluteFill, { transform: [{ rotate: `${d * 2.6}deg` }] }]}><CardFront shot={shots[at.k + d]} /></View>)}
            {shots.length > 0 && <Animated.View style={[StyleSheet.absoluteFill, face(0)]}><CardFront shot={shots[Math.min(at.k, shots.length - 1)]} /></Animated.View>}
            <Animated.View style={[StyleSheet.absoluteFill, face(1)]} pointerEvents={back ? 'auto' : 'none'} aria-hidden={!back}>
              <CardBack from={from} name={name}>
                <ScrollView showsVerticalScrollIndicator={false}><Text style={[{ color: C.ink, fontWeight: '800' }, wishSize(w.text)]}>{w.text}</Text></ScrollView>
              </CardBack>
            </Animated.View>
          </Animated.View>
          {/* 左は戻る、右は進む */}
          <View style={[StyleSheet.absoluteFill, { flexDirection: 'row' }]}>
            <Pressable style={{ flex: 1 }} onPress={() => go(-1)} accessibilityRole="button" accessibilityLabel="前へ" />
            <Pressable style={{ flex: 2 }} onPress={() => go(1)} accessibilityRole="button" accessibilityLabel={!back ? (left ? '次の写真' : '裏返して読む') : last ? '閉じる' : '次の人'} />
          </View>
        </View>
        <Text style={{ textAlign: 'center', color: C.ink, fontSize: 15, fontWeight: '700' }}>{!back ? (left ? `押すと次の写真（あと${left}枚）` : '押すと裏返る') : last ? 'これで全部です' : '押すと次の人'}</Text>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({ head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 18 } });
