import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, Line, Path, RadialGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { REMOTE_UNLOCK, useStore } from '../store';
import { C, card } from '../theme';
import { fx } from '../fx';
import { daysUntil, Friend, LinkRecord, longDate, rng } from '../data';
import { Avatar, PhotoView, Sub } from '../components/ui';
import { useNav } from '../nav';
import * as ImagePicker from 'expo-image-picker';
import { Button } from '../components/nativecn/Button';
import { Text as UIText } from '../components/nativecn/Text';
import { Sheet, SheetDescription, SheetTitle } from '../components/nativecn/Sheet';
import { Card } from '../components/nativecn/Card';
import { Input } from '../components/nativecn/Input';

/** 長押し中の星から広がる点線の輪（2本ずらし） */
function HoldRings({ d, color }: { d: number; color: string }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(a, { toValue: 1, duration: 1100, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [a]);
  return (
    <>
      {[0, 0.5].map((o) => {
        const t = Animated.modulo(Animated.add(a, o), 1);
        return (
          <Animated.View key={o} pointerEvents="none" style={{ position: 'absolute', top: 0, width: d, height: d, borderRadius: d / 2, borderWidth: 2, borderStyle: 'dashed', borderColor: color,
            opacity: t.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), transform: [{ scale: t.interpolate({ inputRange: [0, 1], outputRange: [1, 2.6] }) }] }} />
        );
      })}
    </>
  );
}

const W = 360, H = 420, CX = W / 2, CY = H / 2;

/**
 * Sky: リンクの記録を星座で見せる。
 * 真ん中が自分、友達が星。よく会う人ほど大きく・太く・近く、最近会った人ほど明るい。
 * 名前つきの星はよく会う12人まで（内側5人・外側7人）、それ以外は外周の小さな星。
 */
export default function SkyScreen() {
  const st = useStore();
  const nav = useNav();
  const insets = useSafeAreaInsets();
  // 星の長押し: holding=押している人、armed=長押しが決まった（離すと電話）
  const [holding, setHolding] = useState<string | null>(null);
  const [armed, setArmed] = useState(false);
  const [bgOpen, setBgOpen] = useState(false);
  // 背景を自分の写真にする（カメラロールから）
  const pickBg = async () => {
    fx.tap();
    try {
      if (Platform.OS !== 'web') {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) { st.show('写真へのアクセスを許可してください'); return; }
      }
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
      if (!r.canceled && r.assets[0]) { st.setSkyBg(r.assets[0].uri); setBgOpen(false); st.show('Skyの背景を変えました'); }
    } catch {
      st.show('写真をえらべませんでした');
    }
  };
  // 星空の大きさ: 画面より縦横に広く。位置は k 倍、星の丸は sk 倍（大きくなりすぎないように）
  const win = useWindowDimensions();
  const k = Math.max((win.width * 1.7) / W, (win.height * 1.25) / H), sk = Math.min(k, 1.5);
  const CW = W * k, CH = H * k, z = sk / k; // z: 線や文字を広げすぎないための縮め率
  const vRef = useRef<React.ComponentRef<typeof ScrollView>>(null), hRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const center = () => {
    hRef.current?.scrollTo({ x: (CW - win.width) / 2, animated: false });
    vRef.current?.scrollTo({ y: (CH - win.height) / 2, animated: false });
  };
  useEffect(() => { const t = setTimeout(center, 30); return () => clearTimeout(t); }, []);

  const D = useMemo(() => {
    return st.friends
      .map((f) => {
        const h = st.history(f.id).filter((x) => x.photo);
        return { f, h, n: h.length, last: h.length ? Math.min(...h.map((x) => x.dayOffset)) : 1e9 };
      })
      .filter((x) => x.n > 0)
      .sort((a, b) => b.n - a.n || a.last - b.last);
  }, [st]);

  const pos = useMemo(() => {
    const mx = Math.max(1, ...D.map((x) => x.n));
    const n1 = Math.min(5, D.length), n2 = Math.min(7, Math.max(0, D.length - 5)), nOut = Math.max(0, D.length - 12);
    const P: Record<string, { x: number; y: number; big: boolean }> = {};
    D.forEach((x, i) => {
      const r = rng(i * 31 + x.f.id.length);
      let a: number, dist: number;
      if (i < 5) { a = -Math.PI / 2 + (i * 2 * Math.PI) / n1; dist = 86 + (1 - x.n / mx) * 18; }
      else if (i < 12) { a = -Math.PI / 2 + Math.PI / n2 + ((i - 5) * 2 * Math.PI) / n2; dist = 140 + (1 - x.n / mx) * 10; }
      else { a = ((i - 12) * 2 * Math.PI) / nOut + r() * 0.2; dist = 178 + r() * 16; }
      const px = Math.max(14, Math.min(W - 14, CX + Math.cos(a) * dist * 0.9));
      const py = Math.max(14, Math.min(H - 14, CY + Math.sin(a) * dist));
      P[x.f.id] = { x: px, y: py, big: i < 12 };
    });
    return P;
  }, [D]);

  // いっしょにリンクした人どうしの線
  const pairs = useMemo(() => {
    const g: Record<string, string[]> = {};
    st.links.forEach((l: LinkRecord) => { if (l.group) (g[l.group] ||= []).push(l.with); });
    const out: [string, string][] = [];
    Object.values(g).forEach((ids) => ids.forEach((a, i) => ids.slice(i + 1).forEach((b) => out.push([a, b]))));
    return out.filter(([a, b]) => pos[a]?.big && pos[b]?.big);
  }, [st.links, pos]);

  const bg = useMemo(() => {
    const r = rng(7);
    return Array.from({ length: 70 }, (_, i) => ({ x: r() * W, y: r() * H, r: [0.6, 0.8, 1.1][i % 3], o: 0.12 + r() * 0.43 }));
  }, []);

  const bright = (last: number) => (last < 7 ? 1 : last < 30 ? 0.78 : 0.55);

  const release = (f: Friend) => {
    const go = armed && holding === f.id;
    setHolding(null); setArmed(false);
    if (!go) return;
    const why = st.remoteBlock(f.id); if (why) { st.show(why); return; }
    fx.snap(); nav.open({ kind: 'remote', id: f.id });
  };
  const held = D.find((x) => x.f.id === holding)?.f;
  const heldWhy = held ? st.remoteBlock(held.id) : null;

  return (
    <View style={{ flex: 1, backgroundColor: C.skyBottom }}>
      {st.skyBg && (
        <>
          <Image source={{ uri: st.skyBg }} resizeMode="cover" style={StyleSheet.absoluteFill} />
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#00000059' }]} />
        </>
      )}
      {/* 星空は画面より広く、縦横にスクロールして見わたす。開いたときは自分が真ん中 */}
      <ScrollView ref={vRef} style={{ flex: 1 }} onContentSizeChange={center} showsVerticalScrollIndicator={false} bounces={false}>
        <ScrollView ref={hRef} horizontal showsHorizontalScrollIndicator={false} bounces={false} onContentSizeChange={center}>
          <View style={{ width: CW, height: CH }}>
            <Svg width={CW} height={CH} viewBox={`0 0 ${W} ${H}`}>
              <Defs>
                <RadialGradient id="sky" cx="50%" cy="50%" r="70%">
                  <Stop offset="0" stopColor={C.skyTop} />
                  <Stop offset="1" stopColor={C.skyBottom} />
                </RadialGradient>
              </Defs>
              {!st.skyBg && <Rect x={0} y={0} width={W} height={H} fill="url(#sky)" />}
              {bg.map((b, i) => <Circle key={i} cx={b.x} cy={b.y} r={b.r * z * 1.3} fill="#fff" opacity={b.o} />)}
              {pairs.map(([a, b], i) => (
                <Line key={`p${i}`} x1={pos[a].x} y1={pos[a].y} x2={pos[b].x} y2={pos[b].y} stroke="#fff" strokeWidth={z} strokeDasharray={`${3 * z} ${4 * z}`} opacity={0.35} />
              ))}
              {D.map((x) => {
                const q = pos[x.f.id];
                return q.big
                  ? <Line key={`l${x.f.id}`} x1={CX} y1={CY} x2={q.x} y2={q.y} stroke={x.f.color} strokeWidth={(0.8 + Math.sqrt(x.n) * 0.9) * z} opacity={0.3 + bright(x.last) * 0.45} strokeLinecap="round" />
                  : <Line key={`l${x.f.id}`} x1={CX} y1={CY} x2={q.x} y2={q.y} stroke={x.f.color} strokeWidth={0.6 * z} opacity={0.12} />;
              })}
              <Circle cx={CX} cy={CY} r={34 * z} fill={C.accent} opacity={0.16} />
            </Svg>
            {/* まん中の自分: 自分のアイコン */}
            {(() => { const me = 44 * sk; return (
              <View pointerEvents="none" style={{ position: 'absolute', left: CX * k - 50, top: CY * k - me / 2, width: 100, alignItems: 'center' }}>
                <View style={[s.star, { width: me, height: me, borderRadius: me / 2, borderColor: C.accent, shadowColor: C.accent, borderWidth: 3 }]}>
                  <Avatar f={st.me} size={me - 6} />
                </View>
                <Text style={[s.name, { width: 100, fontSize: 12 }]}>あなた</Text>
              </View>
            ); })()}
            {/* 星: その人と最後に撮った写真＋右下に小さいアイコン。よく会う人ほど大きく、最近会った人ほど明るい */}
            {[...D].reverse().map((x) => {
              const q = pos[x.f.id];
              const d = (q.big ? 26 + Math.sqrt(x.n) * 7 : 18) * sk, bw = Math.max(d, 76);
              const photo = x.h[0]?.photo;
              const bd = daysUntil(x.f.month, x.f.day) === 0;
              return (
                <Pressable key={x.f.id} onPress={() => { fx.tap(); st.show(`${x.f.name} ・ 会ってリンク${st.history(x.f.id).length}回 ・ 長押しで電話`); }}
                  onPressIn={() => setHolding(x.f.id)}
                  onLongPress={() => { fx.tap(); setArmed(true); }} delayLongPress={600}
                  onPressOut={() => release(x.f)}
                  accessibilityLabel={`${x.f.name}、${x.n}回リンク。長押しで遠隔リンクの電話`}
                  accessibilityActions={[{ name: 'longpress', label: '遠隔リンクの電話をかける' }]}
                  onAccessibilityAction={() => { const why = st.remoteBlock(x.f.id); if (why) st.show(why); else nav.open({ kind: 'remote', id: x.f.id }); }}
                  style={{ position: 'absolute', left: q.x * k - bw / 2, top: q.y * k - d / 2, width: bw, alignItems: 'center', opacity: 0.55 + bright(x.last) * 0.45 }}>
                  {holding === x.f.id && <HoldRings d={d} color={heldWhy ? C.muted : armed ? '#fff' : x.f.color} />}
                  <View style={[s.star, { width: d, height: d, borderRadius: d / 2, borderColor: x.f.color, shadowColor: x.f.color, borderWidth: q.big ? 2 : 1.5 }]}>
                    {photo ? <PhotoView photo={photo.kind === 'composite' ? photo.parts[0] : photo} emojiSize={d * 0.46} /> : null}
                  </View>
                  {q.big && (
                    <View style={{ position: 'absolute', left: bw / 2 + d * 0.18, top: d * 0.64 }}>
                      <Avatar f={x.f} size={Math.max(14, d * 0.4)} ring={C.bg} />
                    </View>
                  )}
                  {bd && <Text style={{ position: 'absolute', top: -8, left: bw / 2 + d * 0.3, fontSize: 12 }}>✨</Text>}
                  {q.big && <Text numberOfLines={1} style={[s.name, { width: bw }]}>{x.f.name}</Text>}
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      </ScrollView>

      {/* 上: タイトル・カレンダー・期間（星空の上に重ねる） */}
      <View pointerEvents="box-none" style={{ position: 'absolute', top: 0, left: 0, right: 0, paddingTop: insets.top + 12, paddingBottom: 10, paddingHorizontal: 16, gap: 10, backgroundColor: '#05070fb3' }}>
        <View pointerEvents="box-none" style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
          <View pointerEvents="none" style={{ flex: 1 }}>
            <Text style={[{ color: C.ink, fontSize: 22, fontWeight: '800' }, s.shadow]}>あなたの<Text style={{ color: C.accent, fontWeight: '900' }}> Sky</Text></Text>
            <Sub style={s.shadow}>{D.length ? `${D.length}人とリンクしています` : 'リンクして撮った人が星になります'}</Sub>
          </View>
          <Pressable style={[s.round, { marginRight: 8 }]} onPress={() => { fx.tap(); setBgOpen(true); }} accessibilityLabel="Skyの背景を変える">
            <Svg width={20} height={20} viewBox="0 0 24 24">
              <Rect x={3.5} y={4.5} width={17} height={15} rx={3} stroke={C.ink} strokeWidth={1.9} fill="none" />
              <Circle cx={9} cy={9.5} r={1.8} fill={C.ink} />
              <Path d="M4.5 17.5l5-5 3.5 3.5 2.5-2.5 4 4" stroke={C.ink} strokeWidth={1.9} fill="none" strokeLinejoin="round" />
            </Svg>
          </Pressable>
          <Pressable style={s.round} onPress={() => { fx.tap(); nav.open({ kind: 'calendar' }); }} accessibilityLabel="カレンダーを開く">
            <Svg width={20} height={20} viewBox="0 0 24 24">
              <Rect x={3.5} y={5} width={17} height={15.5} rx={3} stroke={C.ink} strokeWidth={1.9} fill="none" />
              <Line x1={3.5} y1={10} x2={20.5} y2={10} stroke={C.ink} strokeWidth={1.9} />
              <Line x1={8} y1={3} x2={8} y2={7} stroke={C.ink} strokeWidth={1.9} strokeLinecap="round" />
              <Line x1={16} y1={3} x2={16} y2={7} stroke={C.ink} strokeWidth={1.9} strokeLinecap="round" />
            </Svg>
          </Pressable>
        </View>
      </View>

      <Sheet open={bgOpen} onClose={() => setBgOpen(false)}>
        <SheetTitle>Skyの背景</SheetTitle>
        <SheetDescription>好きな写真を夜空のかわりに後ろに置けます（自分だけに見えます）</SheetDescription>
        <View style={{ gap: 10, marginTop: 12 }}>
          <Button onPress={pickBg}><UIText>写真をえらぶ</UIText></Button>
          {st.skyBg && <Button variant="outline" onPress={() => { fx.tap(); st.setSkyBg(null); setBgOpen(false); st.show('いつもの夜空にもどしました'); }}><UIText>いつもの夜空にもどす</UIText></Button>}
        </View>
      </Sheet>

      {/* 下: 長押し中の案内（いないときは使い方） */}
      <View pointerEvents="none" style={{ position: 'absolute', left: 16, right: 16, bottom: Math.max(insets.bottom, 10) + 84, alignItems: 'center' }}>
        {held
          ? <View style={s.hold}><Text style={{ color: C.bg, fontWeight: '800', fontSize: 13 }}>{armed && heldWhy ? heldWhy : armed ? `離すと ${held.name} に電話（遠隔リンク）` : `そのまま押すと ${held.name} に電話`}</Text></View>
          : <Sub style={[{ textAlign: 'center', backgroundColor: '#000000aa', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6, overflow: 'hidden' }]}>{D.length ? `星を長押しすると、電話しながら2人で撮れます（会ってリンク${REMOTE_UNLOCK}回から）` : 'まだ星がありません。会った人とリンクして撮ると、ここに星が増えていきます'}</Sub>}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  star: { overflow: 'hidden', backgroundColor: C.surface, shadowOpacity: 0.9, shadowRadius: 10, shadowOffset: { width: 0, height: 0 }, elevation: 6 },
  name: { color: '#fff', fontSize: 11, fontWeight: '700', textAlign: 'center', marginTop: 3, textShadowColor: '#000', textShadowRadius: 4 },
  shadow: { textShadowColor: '#000', textShadowRadius: 6 },
  hold: { alignSelf: 'center', maxWidth: '92%', backgroundColor: C.ink, borderRadius: 999, paddingVertical: 7, paddingHorizontal: 16 },
  round: { width: 42, height: 42, borderRadius: 21, borderWidth: 1, borderColor: C.line, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center' },
  seg: { flexDirection: 'row', alignSelf: 'center', gap: 4, backgroundColor: C.surface, borderColor: C.line, borderWidth: 1, borderRadius: 999, padding: 4 },
  segBtn: { paddingVertical: 6, paddingHorizontal: 16, borderRadius: 999 },
});
