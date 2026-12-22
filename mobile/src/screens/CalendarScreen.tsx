import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../store';
import { C, card } from '../theme';
import { fx } from '../fx';
import { daysUntil, today } from '../data';
import { BirthdayStory } from './BirthdayStory';
import { Badge } from '../components/nativecn/Badge';
import { Avatar, Sub } from '../components/ui';
import { PageHead } from './MemoriesScreen';
import { Button } from '../components/nativecn/Button';
import { Card } from '../components/nativecn/Card';
import { Input } from '../components/nativecn/Input';
import { Text as UIText } from '../components/nativecn/Text';
import { Separator } from '../components/nativecn/Separator';
import { Sheet, SheetDescription, SheetTitle } from '../components/nativecn/Sheet';

const WD = ['日', '月', '火', '水', '木', '金', '土'];
const EMOJIS = ['💞', '🎉', '🌱', '🎸', '✈️', '🎓', '🏠', '⭐'];

/** カレンダーはサブ機能: 誕生日と記念日だけ */
export default function CalendarScreen({ asTab }: { asTab?: boolean } = {}) {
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
  const bdays = st.friends
    .filter((f) => daysUntil(f.month, f.day) <= 14)
    .sort((a, b) => daysUntil(a.month, a.day) - daysUntil(b.month, b.day));
  const [story, setStory] = useState<number | null>(null);
  const as = (d: number) => st.annivs.filter((a) => a.month === m + 1 && a.day === d);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
      <PageHead title="カレンダー" noBack={asTab} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 140, gap: 14 }}>
        {/* 誕生日が近い人（今日〜2週間）。押すと寄せ書きのストーリー */}
        {bdays.length > 0 && (
          <View style={{ gap: 6 }}>
            <Text style={{ color: C.ink, fontWeight: '800' }}>もうすぐ誕生日</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingTop: 12, paddingBottom: 2 }}>
              {bdays.map((f, k) => {
                const n = daysUntil(f.month, f.day);
                const wrote = (st.wishes[f.id] || []).some((w) => w.from === 'me');
                return (
                  <Pressable key={f.id} onPress={() => { fx.tap(); setStory(k); }} style={{ alignItems: 'center', width: 70, gap: 4, opacity: wrote ? 0.6 : 1 }}
                    accessibilityLabel={`${f.name}さんの寄せ書きを開く${n === 0 ? '（今日が誕生日）' : `（あと${n}日）`}`}>
                    {n === 0 && <Text style={{ position: 'absolute', top: -12, zIndex: 2, fontSize: 18 }}>👑</Text>}
                    <Avatar f={f} size={62} ring={n === 0 ? C.gold : C.accent} />
                    <Text style={{ color: C.ink, fontSize: 12, fontWeight: '700' }}>{f.name}</Text>
                    <Badge variant={wrote ? 'secondary' : n === 0 ? 'gold' : 'outline'} className="px-2 py-0">
                      <UIText className="text-[10px]">{wrote ? '✓ 送った' : n === 0 ? '今日🎂' : `あと${n}日`}</UIText>
                    </Badge>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        )}
        <Pressable className="flex-row items-center gap-3 rounded-[22px] border border-gold/40 bg-gold/10 p-4 active:opacity-80" onPress={() => setAdding({ m: m + 1, d: day ?? t.getDate() })}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: C.gold, fontWeight: '800', fontSize: 16 }}>記念日を追加</Text>
            <Sub>付き合った日など。毎年みんなのカレンダーに</Sub>
          </View>
          <Text style={{ fontSize: 24 }}>📅</Text>
        </Pressable>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Button variant="outline" size="icon" onPress={() => move(-1)} accessibilityLabel="前の月"><UIText className="text-xl">‹</UIText></Button>
          <Text style={{ color: C.ink, fontWeight: '900', fontSize: 20 }}>{y}年 {m + 1}月</Text>
          <Button variant="outline" size="icon" onPress={() => move(1)} accessibilityLabel="次の月"><UIText className="text-xl">›</UIText></Button>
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
        <Sub style={{ textAlign: 'center' }}>友達と撮った写真は、チャットの右上から見返せます</Sub>
      </ScrollView>

      <Sheet open={day !== null} onClose={() => setDay(null)}>
        {day !== null && (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Text style={{ color: C.ink, fontSize: 44, fontWeight: '900' }}>{day}</Text>
              <View>
                <Text style={{ color: C.ink, fontWeight: '700' }}>{y}年{m + 1}月 ・ {WD[new Date(y, m, day).getDay()]}曜日</Text>
                <Sub>{ps(day).length ? `誕生日 ${ps(day).length}人 ` : ''}{as(day).length ? `記念日 ${as(day).length}件` : ''}{!ps(day).length && !as(day).length ? '予定はありません' : ''}</Sub>
              </View>
            </View>
            {ps(day).map((p) => (
              <Card key={p.id} className="flex-row items-center gap-2.5 p-3">
                <Avatar f={p} size={36} /><Text style={{ color: C.ink, fontWeight: '700', flex: 1 }}>{p.name}の誕生日</Text><Text>🎂</Text>
              </Card>
            ))}
            {as(day).map((a) => (
              <Card key={a.id} className="flex-row items-center gap-2.5 p-3">
                <Text style={{ fontSize: 24 }}>{a.emoji}</Text>
                <Text style={{ color: C.ink, fontWeight: '700', flex: 1 }}>{a.title}</Text>
                <Sub>{a.who === 'me' ? 'あなた' : st.friend(a.who)?.name}</Sub>
              </Card>
            ))}
            <Separator className="my-1" />
            <Button variant="outline" className="border-dashed border-primary" onPress={() => { const d = day; setDay(null); setAdding({ m: m + 1, d }); }}>
              <UIText className="text-primary">＋ この日に記念日を追加</UIText>
            </Button>
          </>
        )}
      </Sheet>

      <AnnivForm pre={adding} onClose={() => setAdding(null)} />
      <BirthdayStory people={bdays} start={story} onClose={() => setStory(null)} />
    </View>
  );
}

function AnnivForm({ pre, onClose }: { pre: { m: number; d: number } | null; onClose: () => void }) {
  const st = useStore();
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
    <Sheet open onClose={onClose}>
        <SheetTitle>{pre.m}月{pre.d}日の記念日</SheetTitle>
        <SheetDescription>毎年みんなのカレンダーに表示されます</SheetDescription>
        <Input value={title} onChangeText={setTitle} placeholder="例: 付き合った日" maxLength={20} autoFocus />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {EMOJIS.map((e) => (
            <Pressable key={e} onPress={() => setEmoji(e)} accessibilityLabel={`絵文字 ${e}`} accessibilityState={{ selected: emoji === e }}
              className={emoji === e ? 'h-12 w-12 items-center justify-center rounded-2xl border-2 border-primary bg-primary/15' : 'h-12 w-12 items-center justify-center rounded-2xl border border-border bg-background'}>
              <Text style={{ fontSize: 22 }}>{e}</Text>
            </Pressable>
          ))}
        </View>
        <Button size="lg" disabled={!title.trim()} onPress={save}><UIText>追加する</UIText></Button>
    </Sheet>
  );
}

const s = StyleSheet.create({
  cell: { width: `${100 / 7}%`, aspectRatio: 0.86, padding: 2 },
  inner: { flex: 1, borderRadius: 12, borderWidth: 1, borderColor: 'transparent', alignItems: 'center', paddingTop: 5 },
});
