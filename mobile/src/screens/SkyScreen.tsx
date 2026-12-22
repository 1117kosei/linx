import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, Line, RadialGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { REMOTE_UNLOCK, useStore } from '../store';
import { C, card } from '../theme';
import { fx } from '../fx';
import { daysUntil, Friend, LinkRecord, longDate, rng } from '../data';
import { Avatar, PhotoView, Sub } from '../components/ui';
import { useNav } from '../nav';
import { Button } from '../components/nativecn/Button';
import { Card } from '../components/nativecn/Card';
import { Input } from '../components/nativecn/Input';
import { Tabs, TabsList, TabsTrigger } from '../components/nativecn/Tabs';
import { Text as UIText } from '../components/nativecn/Text';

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

type Period = 'month' | 'year' | 'all';
const PERIODS: [Period, string, number][] = [['month', '今月', 31], ['year', '今年', 365], ['all', 'ぜんぶ', 1e9]];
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
  const [period, setPeriod] = useState<Period>('month');
  const [searching, setSearching] = useState(false);
  const [q, setQ] = useState('');
  const [width, setWidth] = useState(W);
  // 星の長押し: holding=押している人、armed=長押しが決まった（離すと電話）
  const [holding, setHolding] = useState<string | null>(null);
  const [armed, setArmed] = useState(false);
  const k = width / W;

  const D = useMemo(() => {
    const lim = PERIODS.find((p) => p[0] === period)![2];
    return st.friends
      .map((f) => {
        const h = st.history(f.id).filter((x) => x.dayOffset < lim && x.photo);
        return { f, h, n: h.length, last: h.length ? Math.min(...h.map((x) => x.dayOffset)) : 1e9 };
      })
      .filter((x) => x.n > 0)
      .sort((a, b) => b.n - a.n || a.last - b.last);
  }, [st, period]);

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

  const label = PERIODS.find((p) => p[0] === period)![1];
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
    <View style={{ flex: 1 }}>
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 16, paddingBottom: 140, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.ink, fontSize: 22, fontWeight: '800' }}>あなたの<Text style={{ color: C.accent, fontWeight: '900' }}> Sky</Text></Text>
          <Sub>{D.length ? `${label} ${D.length}人とリンクして撮りました` : 'リンクして撮った人が星になります'}</Sub>
        </View>
        <Pressable style={s.round} onPress={() => { fx.tap(); nav.open({ kind: 'calendar' }); }} accessibilityLabel="カレンダーを開く">
          <Svg width={20} height={20} viewBox="0 0 24 24">
            <Rect x={3.5} y={5} width={17} height={15.5} rx={3} stroke={C.ink} strokeWidth={1.9} fill="none" />
            <Line x1={3.5} y1={10} x2={20.5} y2={10} stroke={C.ink} strokeWidth={1.9} />
            <Line x1={8} y1={3} x2={8} y2={7} stroke={C.ink} strokeWidth={1.9} strokeLinecap="round" />
            <Line x1={16} y1={3} x2={16} y2={7} stroke={C.ink} strokeWidth={1.9} strokeLinecap="round" />
          </Svg>
        </Pressable>
      </View>

      <Tabs value={period} onValueChange={(v) => { fx.tap(); setPeriod(v as Period); setSearching(false); setQ(''); }}>
        <TabsList>
          {PERIODS.map(([p, l]) => (
            <TabsTrigger key={p} value={p}><UIText>{l}</UIText></TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {/* ぜんぶ: 人をさがして昔の写真を見返す */}
      {period === 'all' && (searching ? (
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Input value={q} onChangeText={setQ} placeholder="名前かIDでさがす" autoFocus autoCapitalize="none" autoCorrect={false} className="flex-1 rounded-full" />
            <Pressable hitSlop={8} onPress={() => { setSearching(false); setQ(''); }}><Sub>やめる</Sub></Pressable>
          </View>
          {(() => {
            const key = q.trim().replace(/^@/, '').toLowerCase();
            const hits = D.filter((x) => !key || x.f.name.includes(key) || x.f.handle.toLowerCase().includes(key));
            if (!hits.length) return <Sub style={{ textAlign: 'center', marginVertical: 8 }}>「{q}」と撮った写真はありません</Sub>;
            return hits.map((x) => {
              const first = Math.max(...x.h.map((y) => y.dayOffset));
              return (
                <Pressable key={x.f.id} onPress={() => { fx.tap(); nav.open({ kind: 'memories', id: x.f.id }); }}
                  className="flex-row items-center gap-3 rounded-[22px] border border-border bg-card p-3 active:opacity-80">
                  <View style={{ width: 48, height: 48, borderRadius: 24, overflow: 'hidden', borderWidth: 2, borderColor: x.f.color }}>
                    {x.h[0]?.photo && <PhotoView photo={x.h[0].photo.kind === 'composite' ? x.h[0].photo.parts[0] : x.h[0].photo} />}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: C.ink, fontWeight: '800' }}>{x.f.name}</Text>
                    <Sub>{x.n}枚 ・ はじめて {longDate(first)}</Sub>
                  </View>
                  <Text style={{ color: C.muted, fontSize: 18 }}>›</Text>
                </Pressable>
              );
            });
          })()}
        </View>
      ) : (
        <Pressable onPress={() => { fx.tap(); setSearching(true); }} accessibilityLabel="人をさがす"
          className="flex-row items-center gap-2 rounded-full border border-border bg-card px-4 py-3 active:opacity-80">
          <Svg width={18} height={18} viewBox="0 0 24 24">
            <Circle cx={11} cy={11} r={6.5} stroke={C.muted} strokeWidth={2} fill="none" />
            <Line x1={16} y1={16} x2={20.5} y2={20.5} stroke={C.muted} strokeWidth={2} strokeLinecap="round" />
          </Svg>
          <Sub>人をさがして昔の写真を見返す</Sub>
        </Pressable>
      ))}

      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ width: '100%', aspectRatio: W / H, borderRadius: 24, overflow: 'hidden', borderWidth: 1, borderColor: C.line }}>
        <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`}>
          <Defs>
            <RadialGradient id="sky" cx="50%" cy="50%" r="70%">
              <Stop offset="0" stopColor={C.skyTop} />
              <Stop offset="1" stopColor={C.skyBottom} />
            </RadialGradient>
          </Defs>
          <Rect x={0} y={0} width={W} height={H} fill="url(#sky)" />
          {bg.map((b, i) => <Circle key={i} cx={b.x} cy={b.y} r={b.r} fill="#fff" opacity={b.o} />)}
          {pairs.map(([a, b], i) => (
            <Line key={`p${i}`} x1={pos[a].x} y1={pos[a].y} x2={pos[b].x} y2={pos[b].y} stroke="#fff" strokeWidth={1} strokeDasharray="3 4" opacity={0.35} />
          ))}
          {D.map((x) => {
            const q = pos[x.f.id];
            return q.big
              ? <Line key={`l${x.f.id}`} x1={CX} y1={CY} x2={q.x} y2={q.y} stroke={x.f.color} strokeWidth={0.8 + Math.sqrt(x.n) * 0.9} opacity={0.3 + bright(x.last) * 0.45} strokeLinecap="round" />
              : <Line key={`l${x.f.id}`} x1={CX} y1={CY} x2={q.x} y2={q.y} stroke={x.f.color} strokeWidth={0.6} opacity={0.12} />;
          })}
          <Circle cx={CX} cy={CY} r={34} fill={C.accent} opacity={0.16} />
          <Circle cx={CX} cy={CY} r={14} fill={C.accent} />
          <Circle cx={CX} cy={CY} r={6.5} fill="#fff" />
          <SvgText x={CX} y={CY + 30} fill="#fff" fontSize={11} fontWeight="800" textAnchor="middle">あなた</SvgText>
        </Svg>
        {/* 星: その人と最後に撮った写真＋右下に小さいアイコン。よく会う人ほど大きく、最近会った人ほど明るい */}
        {[...D].reverse().map((x) => {
          const q = pos[x.f.id];
          const d = (q.big ? 26 + Math.sqrt(x.n) * 7 : 18) * k, bw = Math.max(d, 76);
          const photo = x.h[0]?.photo;
          const bd = daysUntil(x.f.month, x.f.day) === 0;
          return (
            <Pressable key={x.f.id} onPress={() => { fx.tap(); nav.open({ kind: 'memories', id: x.f.id }); }}
              onPressIn={() => setHolding(x.f.id)}
              onLongPress={() => { fx.tap(); setArmed(true); }} delayLongPress={600}
              onPressOut={() => release(x.f)}
              accessibilityLabel={`${x.f.name}、${label}${x.n}回リンク。押すと思い出、長押しで遠隔リンクの電話`}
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
        {held && <View style={s.hold}><Text style={{ color: C.bg, fontWeight: '800', fontSize: 13 }}>{armed && heldWhy ? heldWhy : armed ? `離すと ${held.name} に電話（遠隔リンク）` : `そのまま押すと ${held.name} に電話`}</Text></View>}
      </View>

      <Sub style={{ textAlign: 'center' }}>{D.length ? `星を押すと思い出、長押しで電話しながら2人で撮れます（会ってリンク${REMOTE_UNLOCK}回から）` : 'まだ星がありません。会った人とリンクして撮ると、ここに星が増えていきます'}</Sub>
    </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  star: { overflow: 'hidden', backgroundColor: C.surface, shadowOpacity: 0.9, shadowRadius: 10, shadowOffset: { width: 0, height: 0 }, elevation: 6 },
  name: { color: '#fff', fontSize: 11, fontWeight: '700', textAlign: 'center', marginTop: 3, textShadowColor: '#000', textShadowRadius: 4 },
  hold: { position: 'absolute', bottom: 12, alignSelf: 'center', maxWidth: '92%', backgroundColor: C.ink, borderRadius: 999, paddingVertical: 7, paddingHorizontal: 16 },
  round: { width: 42, height: 42, borderRadius: 21, borderWidth: 1, borderColor: C.line, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center' },
  seg: { flexDirection: 'row', alignSelf: 'center', gap: 4, backgroundColor: C.surface, borderColor: C.line, borderWidth: 1, borderRadius: 999, padding: 4 },
  segBtn: { paddingVertical: 6, paddingHorizontal: 16, borderRadius: 999 },
});
