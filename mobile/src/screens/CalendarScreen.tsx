import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../store';
import { C, card } from '../theme';
import { fx } from '../fx';
import { today } from '../data';
import { Avatar, Sub } from '../components/ui';
import { PageHead } from './MemoriesScreen';

const WD = ['日', '月', '火', '水', '木', '金', '土'];
const EMOJIS = ['💞', '🎉', '🌱', '🎸', '✈️', '🎓', '🏠', '⭐'];

/** カレンダーはサブ機能: 誕生日と記念日だけ */
export default function CalendarScreen() {
  const st = useStore();
  const insets = useSafeAreaInsets();
  const t = today();
  const [y, setY] = useState(t.getFullYear());
  const [m, setM] = useState(t.getMonth()); // 0始まり
  const [day, setDay] = useState<number | null>(null);
  const [adding, setAdding] = useState<{ m: number; d: number } | null>(null);

  const lead = new Date(y, m, 1).getDay(), days = new Date(y, m + 1, 0).getDate();
  const people = [...st.friends];
  const move = (dm: number) => {
    const d = new Date(y, m + dm, 1);
    setY(d.getFullYear()); setM(d.getMonth()); setDay(null);
  };
  const ps = (d: number) => people.filter((p) => p.month === m + 1 && p.day === d);
  const as = (d: number) => st.annivs.filter((a) => a.month === m + 1 && a.day === d);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
      <PageHead title="カレンダー" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 140, gap: 14 }}>
        <Pressable style={s.annw} onPress={() => setAdding({ m: m + 1, d: day ?? t.getDate() })}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: C.gold, fontWeight: '800', fontSize: 16 }}>記念日を追加</Text>
            <Sub>付き合った日など。毎年みんなのカレンダーに</Sub>
          </View>
          <Text style={{ fontSize: 24 }}>📅</Text>
        </Pressable>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Pressable onPress={() => move(-1)} style={s.nav} accessibilityLabel="前の月"><Text style={{ color: C.ink }}>‹</Text></Pressable>
          <Text style={{ color: C.ink, fontWeight: '900', fontSize: 20 }}>{y}年 {m + 1}月</Text>
          <Pressable onPress={() => move(1)} style={s.nav} accessibilityLabel="次の月"><Text style={{ color: C.ink }}>›</Text></Pressable>
        </View>

        <View style={{ flexDirection: 'row' }}>
          {WD.map((w) => <Text key={w} style={{ width: `${100 / 7}%`, textAlign: 'center', color: C.muted, fontSize: 11 }}>{w}</Text>)}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {Array.from({ length: lead }, (_, i) => <View key={`b${i}`} style={s.cell} />)}
          {Array.from({ length: days }, (_, i) => {
            const d = i + 1, P = ps(d), A = as(d);
            const isT = y === t.getFullYear() && m === t.getMonth() && d === t.getDate();
            return (
              <Pressable key={d} style={s.cell} onPress={() => { fx.tap(); setDay(d); }}
                accessibilityLabel={`${m + 1}月${d}日${P.length ? `、${P.length}人の誕生日` : ''}${A.length ? `、記念日${A.length}件` : ''}`}>
                <View style={[s.inner, (P.length || A.length) ? { backgroundColor: C.surface, borderColor: C.line } : null, isT && { backgroundColor: C.ink }, day === d && { borderColor: C.accent }]}>
                  <Text style={{ color: isT ? C.bg : C.ink, fontWeight: '800' }}>{d}</Text>
                  <View style={{ flexDirection: 'row', marginTop: 2 }}>
                    {P.slice(0, 2).map((p, j) => <View key={p.id} style={{ marginLeft: j ? -5 : 0 }}><Avatar f={p} size={14} /></View>)}
                    {A.slice(0, 1).map((a) => <Text key={a.id} style={{ fontSize: 10 }}>{a.emoji}</Text>)}
                  </View>
                </View>
              </Pressable>
            );
          })}
        </View>
        <Sub style={{ textAlign: 'center' }}>リンクや写真の記録は Sky で見られます</Sub>
      </ScrollView>

      <Modal visible={day !== null} transparent animationType="slide" onRequestClose={() => setDay(null)}>
        <Pressable style={s.dim} onPress={() => setDay(null)} />
        {day !== null && (
          <View style={[s.sheet, { paddingBottom: insets.bottom + 20 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Text style={{ color: C.ink, fontSize: 44, fontWeight: '900' }}>{day}</Text>
              <View>
                <Text style={{ color: C.ink, fontWeight: '700' }}>{y}年{m + 1}月 ・ {WD[new Date(y, m, day).getDay()]}曜日</Text>
                <Sub>{ps(day).length ? `誕生日 ${ps(day).length}人 ` : ''}{as(day).length ? `記念日 ${as(day).length}件` : ''}{!ps(day).length && !as(day).length ? '予定はありません' : ''}</Sub>
              </View>
            </View>
            {ps(day).map((p) => (
              <View key={p.id} style={[card, { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 }]}>
                <Avatar f={p} size={36} /><Text style={{ color: C.ink, fontWeight: '700', flex: 1 }}>{p.name}の誕生日</Text><Text>🎂</Text>
              </View>
            ))}
            {as(day).map((a) => (
              <View key={a.id} style={[card, { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 }]}>
                <Text style={{ fontSize: 24 }}>{a.emoji}</Text>
                <Text style={{ color: C.ink, fontWeight: '700', flex: 1 }}>{a.title}</Text>
                <Sub>{a.who === 'me' ? 'あなた' : st.friend(a.who)?.name}</Sub>
              </View>
            ))}
            <Pressable style={s.addDay} onPress={() => { const d = day; setDay(null); setAdding({ m: m + 1, d }); }}>
              <Text style={{ color: C.accent, fontWeight: '700' }}>＋ この日に記念日を追加</Text>
            </Pressable>
          </View>
        )}
      </Modal>

      <AnnivForm pre={adding} onClose={() => setAdding(null)} />
    </View>
  );
}

function AnnivForm({ pre, onClose }: { pre: { m: number; d: number } | null; onClose: () => void }) {
  const st = useStore();
  const insets = useSafeAreaInsets();
  const [title, setTitle] = useState('');
  const [emoji, setEmoji] = useState(EMOJIS[0]);
  if (!pre) return null;
  const save = () => {
    if (!title.trim()) return;
    st.addAnniversary({ title: title.trim(), month: pre.m, day: pre.d, emoji });
    st.show(`${pre.m}月${pre.d}日に「${title.trim()}」を追加しました`);
    setTitle('');
    onClose();
  };
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.dim} onPress={onClose} />
      <View style={[s.sheet, { paddingBottom: insets.bottom + 20 }]}>
        <Text style={{ color: C.ink, fontWeight: '800', fontSize: 18 }}>{pre.m}月{pre.d}日の記念日</Text>
        <TextInput value={title} onChangeText={setTitle} placeholder="例: 付き合った日" placeholderTextColor={C.muted}
          style={[card, { color: C.ink, fontSize: 16, padding: 14 }]} maxLength={20} autoFocus />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {EMOJIS.map((e) => (
            <Pressable key={e} onPress={() => setEmoji(e)} style={[s.emo, emoji === e && { borderColor: C.accent, backgroundColor: C.surface2 }]}>
              <Text style={{ fontSize: 22 }}>{e}</Text>
            </Pressable>
          ))}
        </View>
        <Pressable onPress={save} style={{ backgroundColor: C.accent, borderRadius: 999, paddingVertical: 14, alignItems: 'center', opacity: title.trim() ? 1 : 0.4 }}>
          <Text style={{ color: '#fff', fontWeight: '800' }}>追加する</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  annw: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 20, borderWidth: 1, borderColor: '#5a4618', backgroundColor: '#1c170c', padding: 14 },
  nav: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  cell: { width: `${100 / 7}%`, aspectRatio: 0.86, padding: 2 },
  inner: { flex: 1, borderRadius: 12, borderWidth: 1, borderColor: 'transparent', alignItems: 'center', paddingTop: 5 },
  dim: { flex: 1, backgroundColor: 'rgba(0,0,0,.55)' },
  sheet: { backgroundColor: '#121217', borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 20, gap: 12, borderColor: C.line, borderWidth: 1 },
  addDay: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.accent, borderRadius: 16, paddingVertical: 14, alignItems: 'center' },
  emo: { width: 46, height: 46, borderRadius: 14, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
});
