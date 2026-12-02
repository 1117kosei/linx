import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, Line, RadialGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { useStore } from '../store';
import { C, card } from '../theme';
import { fx } from '../fx';
import { daysUntil, Friend, LinkRecord, rng } from '../data';
import { Avatar, PhotoView, Sub } from '../components/ui';
import { useNav } from '../nav';
import { Button } from '../components/nativecn/Button';
import { Card } from '../components/nativecn/Card';
import { Tabs, TabsList, TabsTrigger } from '../components/nativecn/Tabs';
import { Text as UIText } from '../components/nativecn/Text';

type Period = 'month' | 'year' | 'all';
const PERIODS: [Period, string, number][] = [['month', '今月', 31], ['year', '今年', 365], ['all', 'ぜんぶ', 1e9]];
const W = 360, H = 420, CX = W / 2, CY = H / 2;
const BIG = 8;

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
  const [width, setWidth] = useState(W);
  const k = width / W;

  const DD = useMemo(() => {
    const lim = PERIODS.find((p) => p[0] === period)![2];
    const all = st.friends
      .map((f) => {
        const h = st.history(f.id).filter((x) => x.dayOffset < lim && x.photo);
        return { f, h, n: h.length, last: h.length ? Math.min(...h.map((x) => x.dayOffset)) : 1e9 };
      })
      .filter((x) => x.n > 0)
      .sort((a, b) => b.n - a.n || a.last - b.last)
    ;
    return { list: all.slice(0, 36), all, total: all.length }; // 1年・ぜんぶで多すぎるときは、よく会う36人まで（写真の星は12人、残りは小さい点）
  }, [st, period]);
  const D = DD.list;

  const pos = useMemo(() => {
    const mx = Math.max(1, ...D.map((x) => x.n));
    // 写真の星は8人まで（内側4人・外側4人）。それ以外は小さい点にして、空の下に一覧で出す
    const one = D.length <= 6, inner = one ? D.length : 4;
    const n1 = Math.min(inner, D.length), n2 = Math.min(BIG - inner, Math.max(0, D.length - inner)), nOut = Math.max(0, D.length - BIG);
    const P: Record<string, { x: number; y: number; big: boolean }> = {};
    D.forEach((x, i) => {
      const r = rng(i * 31 + x.f.id.length);
      let a: number, dist: number;
      if (i < inner) { a = -Math.PI / 2 + (i * 2 * Math.PI) / n1; dist = (one ? 118 : 92) + (1 - x.n / mx) * 14; }
      else if (i < BIG) { a = -Math.PI / 2 + Math.PI / n2 + ((i - inner) * 2 * Math.PI) / n2; dist = 158; }
      else { a = ((i - BIG) * 2 * Math.PI) / nOut + r() * 0.2; dist = 188 + r() * 12; }
      const px = Math.max(30, Math.min(W - 30, CX + Math.cos(a) * dist * 0.88));
      const py = Math.max(30, Math.min(H - 40, CY + Math.sin(a) * dist));
      P[x.f.id] = { x: px, y: py, big: i < BIG };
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

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 16, paddingBottom: 140, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.ink, fontSize: 22, fontWeight: '800' }}>あなたの<Text style={{ color: C.accent, fontWeight: '900' }}> Sky</Text></Text>
          <Sub>{DD.total ? `${label} ${DD.total}人とリンクして撮りました${DD.total > BIG ? ' ・ 大きい星はよく会う8人' : ''}` : 'リンクして撮った人が星になります'}</Sub>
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

      <Tabs value={period} onValueChange={(v) => { fx.tap(); setPeriod(v as Period); }}>
        <TabsList>
          {PERIODS.map(([p, l]) => (
            <TabsTrigger key={p} value={p}><UIText>{l}</UIText></TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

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
          const nb = Math.min(BIG, D.length), base = nb <= 3 ? 58 : nb <= 5 ? 50 : 42;
          const d = (q.big ? base + Math.min(14, Math.sqrt(x.n) * 4) : 20) * k, bw = Math.max(d, 84);
          const photo = x.h[0]?.photo;
          const bd = daysUntil(x.f.month, x.f.day) === 0;
          return (
            <Pressable key={x.f.id} onPress={() => { fx.tap(); nav.open({ kind: 'memories', id: x.f.id }); }}
              accessibilityLabel={`${x.f.name}、${label}${x.n}回リンク。押すと思い出を見る`}
              style={{ position: 'absolute', left: q.x * k - bw / 2, top: q.y * k - d / 2, width: bw, alignItems: 'center', opacity: 0.55 + bright(x.last) * 0.45 }}>
              {q.big ? (
                <View style={[s.star, { width: d, height: d, borderRadius: d / 2, borderColor: x.f.color, shadowColor: x.f.color, borderWidth: 2 }]}>
                  {photo ? <PhotoView photo={photo.kind === 'composite' ? photo.parts[0] : photo} emojiSize={d * 0.46} /> : null}
                </View>
              ) : (
                <View style={{ width: d, height: d, alignItems: 'center', justifyContent: 'center' }}>
                  <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: x.f.color, shadowColor: x.f.color, shadowOpacity: 1, shadowRadius: 5 }} />
                </View>
              )}
              {q.big && (
                <View style={{ position: 'absolute', left: bw / 2 + d * 0.18, top: d * 0.64 }}>
                  <Avatar f={x.f} size={Math.max(14, d * 0.4)} ring={C.bg} />
                </View>
              )}
              {bd && q.big && <Text style={{ position: 'absolute', top: -8, left: bw / 2 + d * 0.3, fontSize: 12 }}>✨</Text>}
              {q.big && <Text numberOfLines={1} style={[s.name, { width: bw }]}>{x.f.name}</Text>}
            </Pressable>
          );
        })}
      </View>

      {DD.all.length > BIG && (
        <View style={{ gap: 8 }}>
          <Text style={{ color: C.ink, fontWeight: '800' }}>ほかに会った人 <Text style={{ color: C.muted, fontWeight: '600' }}>{DD.all.length - BIG}人</Text></Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
            {DD.all.slice(BIG).map((x) => {
              const ph = x.h[0]?.photo;
              return (
                <Pressable key={x.f.id} onPress={() => { fx.tap(); nav.open({ kind: 'memories', id: x.f.id }); }} style={{ alignItems: 'center', width: 64, gap: 4 }}
                  accessibilityLabel={`${x.f.name}、${label}${x.n}回リンク。押すと思い出を見る`}>
                  <View style={[s.star, { width: 54, height: 54, borderRadius: 27, borderWidth: 2, borderColor: x.f.color, shadowColor: x.f.color }]}>
                    {ph ? <PhotoView photo={ph.kind === 'composite' ? ph.parts[0] : ph} emojiSize={24} /> : null}
                  </View>
                  <Text numberOfLines={1} style={{ color: C.ink, fontSize: 11, fontWeight: '700' }}>{x.f.name}</Text>
                  <Text style={{ color: C.muted, fontSize: 10 }}>{x.n}回</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}
      <Sub style={{ textAlign: 'center' }}>{D.length ? '星を押すと、その人と撮った写真を振り返れます' : 'まだ星がありません。会った人とリンクして撮ると、ここに星が増えていきます'}</Sub>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  star: { overflow: 'hidden', backgroundColor: C.surface, shadowOpacity: 0.9, shadowRadius: 10, shadowOffset: { width: 0, height: 0 }, elevation: 6 },
  name: { color: '#fff', fontSize: 11, fontWeight: '700', textAlign: 'center', marginTop: 3, textShadowColor: '#000', textShadowRadius: 4 },
  round: { width: 42, height: 42, borderRadius: 21, borderWidth: 1, borderColor: C.line, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center' },
  seg: { flexDirection: 'row', alignSelf: 'center', gap: 4, backgroundColor: C.surface, borderColor: C.line, borderWidth: 1, borderRadius: 999, padding: 4 },
  segBtn: { paddingVertical: 6, paddingHorizontal: 16, borderRadius: 999 },
});
