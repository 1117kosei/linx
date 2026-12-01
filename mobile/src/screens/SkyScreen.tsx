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
  const [period, setPeriod] = useState<Period>('year');
  const [sel, setSel] = useState<string | null>(null);
  const [width, setWidth] = useState(W);
  const k = width / W;

  const D = useMemo(() => {
    const lim = PERIODS.find((p) => p[0] === period)![2];
    return st.friends
      .map((f) => {
        const h = st.history(f.id).filter((x) => x.dayOffset < lim);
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

  const S = sel ? D.find((x) => x.f.id === sel) : undefined;
  const label = PERIODS.find((p) => p[0] === period)![1];
  const bright = (last: number) => (last < 7 ? 1 : last < 30 ? 0.78 : 0.55);

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 16, paddingBottom: 140, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.ink, fontSize: 22, fontWeight: '800' }}>あなたの<Text style={{ color: C.accent, fontWeight: '900' }}> Sky</Text></Text>
          <Sub>{D.length}人とつながっています{D.length > 12 ? ' ・ 名前つきはよく会う12人' : ''}</Sub>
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

      <View style={s.seg}>
        {PERIODS.map(([p, l]) => (
          <Pressable key={p} onPress={() => { fx.tap(); setPeriod(p); }} style={[s.segBtn, period === p && { backgroundColor: C.accent }]}
            accessibilityRole="tab" accessibilityState={{ selected: period === p }}>
            <Text style={{ color: period === p ? '#fff' : C.muted, fontWeight: '700', fontSize: 13 }}>{l}</Text>
          </Pressable>
        ))}
      </View>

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
          {[...D].sort((a, b) => Number(pos[a.f.id].big) - Number(pos[b.f.id].big)).map((x) => {
            const q = pos[x.f.id], on = sel === x.f.id;
            if (!q.big) return (
              <React.Fragment key={x.f.id}>
                {on && <Circle cx={q.x} cy={q.y} r={7} stroke="#fff" strokeWidth={1.2} fill="none" />}
                <Circle cx={q.x} cy={q.y} r={2.4} fill={x.f.color} />
              </React.Fragment>
            );
            const r = 3 + Math.sqrt(x.n) * 1.9, bd = daysUntil(x.f.month, x.f.day) === 0;
            return (
              <React.Fragment key={x.f.id}>
                <Circle cx={q.x} cy={q.y} r={r * 3} fill={x.f.color} opacity={0.16 * bright(x.last)} />
                {on && <Circle cx={q.x} cy={q.y} r={r + 7} stroke="#fff" strokeWidth={1.5} fill="none" />}
                <Circle cx={q.x} cy={q.y} r={r} fill={x.f.color} opacity={bright(x.last)} />
                <Circle cx={q.x} cy={q.y} r={r * 0.42} fill="#fff" opacity={bright(x.last)} />
                {bd && <SvgText x={q.x + r + 2} y={q.y - r} fontSize={12}>✨</SvgText>}
                <SvgText x={q.x} y={q.y + r + 14} fill="#fff" fontSize={11} fontWeight="700" textAnchor="middle" opacity={0.6 + bright(x.last) * 0.4}>{x.f.name}</SvgText>
              </React.Fragment>
            );
          })}
        </Svg>
        {/* タップ用の透明ボタン */}
        {D.map((x) => {
          const q = pos[x.f.id], hit = q.big ? 40 : 20;
          return (
            <Pressable key={x.f.id} onPress={() => { fx.tap(); setSel(sel === x.f.id ? null : x.f.id); }}
              accessibilityLabel={`${x.f.name}、${label}${x.n}回リンク`}
              style={{ position: 'absolute', left: q.x * k - hit / 2, top: q.y * k - hit / 2, width: hit, height: hit, borderRadius: hit / 2 }} />
          );
        })}
      </View>

      {S ? <SelCard f={S.f} n={S.n} last={S.last} h={S.h} label={label} onOpen={() => nav.open({ kind: 'memories', id: S.f.id })} />
        : <Sub style={{ textAlign: 'center' }}>{D.length ? '星をタップすると、その人との思い出が見られます' : 'まだ星がありません。会った人とリンクして撮ると、星が増えていきます'}</Sub>}
    </ScrollView>
  );
}

function SelCard({ f, n, last, h, label, onOpen }: { f: Friend; n: number; last: number; h: LinkRecord[]; label: string; onOpen: () => void }) {
  const t = h.find((x) => x.title);
  return (
    <View style={[card, { gap: 10 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Avatar f={f} size={36} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.ink, fontWeight: '800' }}>{f.name}</Text>
          <Sub>{label} {n}回リンク ・ 最後は{last === 0 ? '今日' : `${last}日前`}{t ? ` ・「${t.title}」` : ''}</Sub>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {h.slice(0, 3).map((x) => (
          <View key={x.id} style={{ flex: 1, aspectRatio: 3 / 4, borderRadius: 10, overflow: 'hidden' }}>
            {x.photo && <PhotoView photo={x.photo} />}
          </View>
        ))}
      </View>
      <Pressable onPress={onOpen} style={{ backgroundColor: C.ink, borderRadius: 999, paddingVertical: 11, alignItems: 'center' }}>
        <Text style={{ color: C.bg, fontWeight: '800' }}>{f.name}との思い出を見る</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  round: { width: 42, height: 42, borderRadius: 21, borderWidth: 1, borderColor: C.line, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center' },
  seg: { flexDirection: 'row', alignSelf: 'center', gap: 4, backgroundColor: C.surface, borderColor: C.line, borderWidth: 1, borderRadius: 999, padding: 4 },
  segBtn: { paddingVertical: 6, paddingHorizontal: 16, borderRadius: 999 },
});
