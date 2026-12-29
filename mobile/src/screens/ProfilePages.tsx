import React, { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as ImagePicker from 'expo-image-picker';
import { useStore } from '../store';
import { useNav } from '../nav';
import { C } from '../theme';
import { fx } from '../fx';
import { Friend, shortDate } from '../data';
import { Avatar, Sub } from '../components/ui';
import { PageHead } from './MemoriesScreen';
import { Hero, NameRow, Pin, PinTile } from './ProfileScreen';
import { DAYS, HANDLE, HANDLE_HELP } from '../components/BirthdayPicker';
import { BirthdayStory } from './BirthdayStory';
import { ReportForm } from '../components/Report';
import { Button } from '../components/nativecn/Button';
import { Card } from '../components/nativecn/Card';
import { Input } from '../components/nativecn/Input';
import { Text as UIText } from '../components/nativecn/Text';
import { Sheet, SheetDescription, SheetTitle } from '../components/nativecn/Sheet';


/** 自分のプロフィールを編集: 写真・名前・ID・紹介文・誕生日 */
export function EditProfileScreen() {
  const st = useStore();
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const [d, setD] = useState(st.me);
  const idOk = HANDLE.test(d.handle);
  const ok = d.name.trim().length > 0 && idOk;

  const pick = async () => {
    fx.tap();
    try {
      if (Platform.OS !== 'web') {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) { st.show('写真へのアクセスを許可してください'); return; }
      }
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 });
      if (!r.canceled && r.assets[0]) setD({ ...d, photo: r.assets[0].uri });
    } catch {
      st.show('写真をえらべませんでした');
    }
  };
  const step = (k: 'month' | 'day', n: number) => {
    fx.tap();
    if (k === 'month') {
      const m = ((d.month - 1 + n + 12) % 12) + 1;
      setD({ ...d, month: m, day: Math.min(d.day, DAYS[m]) });
    } else {
      const max = DAYS[d.month];
      setD({ ...d, day: ((d.day - 1 + n + max) % max) + 1 });
    }
  };
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!ok || busy) return;
    fx.pop();
    setBusy(true);
    try {
      await st.updateMe({ ...d, name: d.name.trim(), bio: (d.bio || '').trim() });
    } catch (e) {
      setBusy(false);
      st.show((e as Error).message === 'bad_words' ? 'その言葉は、名前や紹介文に使えません' : (e as Error).message === 'stopped_photo' ? 'はだかなどが写っているかもしれないので、この写真は使えません。ほかの写真にしてね' : (e as Error).message.includes('handle') ? 'そのIDはもう使われています' : '保存できませんでした。もう一度ためしてね');
      return;
    }
    st.show('プロフィールを保存しました');
    nav.back();
  };
  const Stepper = ({ k, label }: { k: 'month' | 'day'; label: string }) => (
    <View style={s.stepper}>
      <Pressable hitSlop={8} onPress={() => step(k, -1)} accessibilityLabel={`${label}を減らす`}><Text style={s.arrow}>‹</Text></Pressable>
      <Text style={{ color: C.ink, fontWeight: '800', fontSize: 16, minWidth: 48, textAlign: 'center' }}>{k === 'month' ? `${d.month}月` : `${d.day}日`}</Text>
      <Pressable hitSlop={8} onPress={() => step(k, 1)} accessibilityLabel={`${label}を増やす`}><Text style={s.arrow}>›</Text></Pressable>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
      <PageHead title="プロフィールを編集" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 160, gap: 16 }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: 'center', gap: 10 }}>
          <Pressable onPress={pick} accessibilityLabel="プロフィール写真を変える"><Avatar f={d} size={104} /></Pressable>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button variant="outline" size="sm" onPress={pick}><UIText>写真を変える</UIText></Button>
            {d.photo && <Button variant="ghost" size="sm" onPress={() => setD({ ...d, photo: undefined })}><UIText className="text-muted-foreground">写真を外す</UIText></Button>}
          </View>
        </View>

        <View style={{ gap: 6 }}>
          <UIText className="font-bold">名前</UIText>
          <Input value={d.name} onChangeText={(t) => setD({ ...d, name: t })} maxLength={20} placeholder="名前" />
        </View>
        <View style={{ gap: 6 }}>
          <UIText className="font-bold">ID</UIText>
          <Input value={d.handle} onChangeText={(t) => setD({ ...d, handle: t.toLowerCase().replace(/^@/, '') })} autoCapitalize="none" autoCorrect={false} maxLength={20} placeholder="your_id" />
          <Sub style={{ color: idOk ? C.muted : '#ff6b7a', fontSize: 12 }}>{idOk ? '友達がIDでさがすときに使います' : HANDLE_HELP}</Sub>
        </View>
        <View style={{ gap: 6 }}>
          <UIText className="font-bold">紹介文</UIText>
          <Input value={d.bio || ''} onChangeText={(t) => setD({ ...d, bio: t })} maxLength={60} multiline placeholder="ひとこと（なくてもOK）" className="h-20 py-3" style={{ textAlignVertical: 'top' }} />
          <Sub style={{ fontSize: 12, textAlign: 'right' }}>{(d.bio || '').length}/60</Sub>
        </View>
        <View style={{ gap: 6 }}>
          <UIText className="font-bold">誕生日</UIText>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Stepper k="month" label="月" />
            <Stepper k="day" label="日" />
          </View>
          <Sub style={{ fontSize: 12 }}>友達のカレンダーと「もうすぐ誕生日」に出ます</Sub>
        </View>

        <Button size="lg" disabled={!ok || busy} onPress={save}><UIText>{busy ? '保存しています…' : '保存する'}</UIText></Button>
      </ScrollView>
    </View>
  );
}

const BIOS = ['カフェめぐりと写真', '週末はだいたい海', '映画と夜ふかし', '甘いものに目がない', 'バンドでベース弾いてます', 'のんびり生きてる'];

/** 友達のプロフィール: ヒーロー・2人の関係・寄せ書き/欲しいもの/チャット・思い出 */
export function FriendProfileScreen({ id }: { id: string }) {
  const st = useStore();
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const [menu, setMenu] = useState(false);
  const [past, setPast] = useState(false);
  const [story, setStory] = useState<number | null>(null);
  const [detail, setDetail] = useState<Pin | null>(null);
  const f = st.friend(id);
  if (!f) return null;
  const all = st.history(id);
  const isFriend = st.friends.some((x) => x.id === id);
  const bio = f.bio ?? BIOS[f.id.length % BIOS.length];
  // 友達が自分でえらんだピン留め（見本データでは、一緒に撮った写真から数枚）
  const pins: Pin[] = f.pins?.map((x) => ({ key: x.id, title: x.title || 'リンクして撮った写真', date: shortDate(x.dayOffset), photo: x.photo })) ?? all.filter((x) => x.photo).filter((_, i) => i % 3 === 0).slice(0, 6)
    .map((x) => ({ key: `l:${x.id}`, title: x.title || 'リンクして撮った写真', date: shortDate(x.dayOffset), photo: x.photo }));
  const soon = () => st.show('この機能は準備中です');

  const [sure, setSure] = useState('');
  const [bad, setBad] = useState(false); // 通報を書いているところ
  const live = st.live;
  const act = (t: string) => {
    if (!live || t === '制限する') { setMenu(false); st.show(`「${t}」は準備中です`); return; }
    if (sure !== t) { setSure(t); return; }
    setMenu(false);
    nav.back();
    if (t === 'ブロック') live.block(id); else live.unfriend(id);
    st.show(t === 'ブロック' ? `${f.name}をブロックしました` : `${f.name}を友達から外しました`);
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar style={past || story !== null ? 'dark' : 'light'} />
      <ScrollView contentContainerStyle={{ paddingBottom: 150 }} scrollEventThrottle={32} onScroll={(e) => setPast(e.nativeEvent.contentOffset.y > 230)}>
        <Hero f={f} />
        <View style={{ paddingHorizontal: 20, paddingTop: 12, gap: 6 }}>
        <NameRow f={f} right={<Text style={{ color: C.muted, fontSize: 14 }}>リンク <Text style={{ color: C.ink, fontWeight: '800' }}>{all.length}</Text> 回</Text>} />
        {bio ? <Text style={{ color: C.ink, fontSize: 14, lineHeight: 21, marginBottom: 6 }}>{bio}</Text> : null}

        {isFriend ? <>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button variant="outline" className="flex-1 h-11 rounded-xl px-1" onPress={() => { fx.tap(); setStory(0); }}><UIText className="text-sm">寄せ書き</UIText></Button>
          <Button variant="outline" className="flex-1 h-11 rounded-xl px-1" onPress={soon}><UIText className="text-sm">欲しいもの</UIText></Button>
          <Button variant="outline" className="flex-1 h-11 rounded-xl px-1" onPress={() => nav.open({ kind: 'chat', id })}><UIText className="text-sm">チャット</UIText></Button>
        </View>

        {/* ピン留め（本人がえらんだもの） */}
        <Text style={{ color: C.ink, fontSize: 16, fontWeight: '800', marginTop: 8, marginBottom: 6 }}>ピン留め</Text>
        {!pins.length && <Sub>{f.name}はまだピン留めしていません</Sub>}
        </> : <Sub>まだ友達ではありません。会ったらリンクしてみよう</Sub>}
        </View>
        {isFriend && pins.length > 0 && (
          <View style={s.pins}>
            {pins.map((p) => <PinTile key={p.key} pin={p} flat onPress={() => { fx.tap(); setDetail(p); }} />)}
          </View>
        )}
      </ScrollView>

      {/* 戻ると⋯は、スクロールしてもいつも上にある */}
      <View pointerEvents="box-none" style={[s.head, { top: insets.top + 4 }]}>
        <Pressable onPress={nav.back} hitSlop={8} style={s.round} accessibilityRole="button" accessibilityLabel="戻る"><Text style={{ color: C.ink, fontSize: 22 }}>‹</Text></Pressable>
        <Pressable onPress={() => { fx.tap(); setMenu(true); }} hitSlop={8} style={s.round} accessibilityRole="button" accessibilityLabel="メニュー"><Text style={{ color: C.ink, fontSize: 18, fontWeight: '900' }}>⋯</Text></Pressable>
      </View>

      <Sheet open={!!detail} onClose={() => setDetail(null)}>
        {detail && (
          <>
            <View style={{ alignSelf: 'center', width: '50%' }}><PinTile pin={detail} onPress={() => {}} wide /></View>
            <SheetTitle className="text-center">{detail.title}</SheetTitle>
            <SheetDescription className="text-center">{detail.date}</SheetDescription>
          </>
        )}
      </Sheet>

      <Sheet open={menu} onClose={() => { setMenu(false); setSure(''); setBad(false); }}>
        {bad ? <ReportForm kind="person" id={id} name={f.name} onClose={() => { setMenu(false); setBad(false); }} /> : <>
        <SheetTitle>{f.name}</SheetTitle>
        <SheetDescription>相手には通知されません</SheetDescription>
        {live && <Button variant="outline" onPress={() => { fx.tap(); setBad(true); }}><UIText>通報する</UIText></Button>}
        {['制限する', '友達から削除', 'ブロック'].map((t) => (
          <Button key={t} variant="outline" onPress={() => act(t)}>
            <UIText className={t === 'ブロック' ? 'text-destructive' : ''}>{sure === t ? `もう一度押すと${t === 'ブロック' ? 'ブロックします' : '友達から外します'}` : t}</UIText>
          </Button>
        ))}
        </>}
      </Sheet>
      <BirthdayStory people={[f as Friend]} start={story} onClose={() => setStory(null)} />
    </View>
  );
}

const s = StyleSheet.create({
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: C.line, borderRadius: 14, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: C.surface },
  arrow: { color: C.accent, fontSize: 24, fontWeight: '700', paddingHorizontal: 4 },
  head: { position: 'absolute', left: 14, right: 14, flexDirection: 'row', justifyContent: 'space-between' },
  round: { width: 38, height: 38, borderRadius: 19, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' },
  pins: { flexDirection: 'row', flexWrap: 'wrap', gap: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 2, borderRadius: 14, overflow: 'hidden' },
  tile: { aspectRatio: 3 / 4, overflow: 'hidden', backgroundColor: C.surface },
  date: { position: 'absolute', left: 6, bottom: 5, color: '#fff', fontWeight: '800', fontSize: 11, textShadowColor: 'rgba(0,0,0,.6)', textShadowRadius: 4 },
});
