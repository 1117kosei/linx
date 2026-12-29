import React, { useState } from 'react';
import { LinkAvatar } from '../components/LinkAvatar';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { StatusBar } from 'expo-status-bar';
import { photosWith, useStore } from '../store';
import { AddFriendGlyph } from '../components/IconBtn';
import { BirthPhoto } from '../components/BirthPhoto';
import { C, PALETTE } from '../theme';
import { fx } from '../fx';
import { Anniversary, daysUntil, Friend, Photo, Post, shortDate } from '../data';
import { Avatar, Logo, PhotoView, Sub } from '../components/ui';
import { useNav } from '../nav';
import { NEAR } from '../live/near';
import { PokeSettings } from '../components/PushAsk';
import { Link, openRules } from '../components/Rules';
import { ContactForm, DeleteAccount } from '../components/Report';
import { PageHead } from './MemoriesScreen';
import { Button } from '../components/nativecn/Button';
import { Card } from '../components/nativecn/Card';
import { Text as UIText } from '../components/nativecn/Text';
import { Badge } from '../components/nativecn/Badge';
import { Separator } from '../components/nativecn/Separator';
import { Sheet, SheetDescription, SheetTitle } from '../components/nativecn/Sheet';

const ICON = { stroke: '#fff', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };

/** 写真の上に置く、枠なしの白いアイコン */
function IconBtn({ label, onPress, children }: { label: string; onPress: () => void; children: React.ReactNode }) {
  return (
    <Pressable style={s.icon} onPress={() => { fx.tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={label}>
      <Svg width={24} height={24} viewBox="0 0 24 24">{children}</Svg>
    </Pressable>
  );
}

/** 文字だけのボタン */
function TextBtn({ text, label, onPress }: { text: string; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={() => { fx.tap(); onPress(); }} hitSlop={10} style={({ pressed }) => pressed && { opacity: 0.6 }} accessibilityRole="button" accessibilityLabel={label}>
      <Text style={s.b}>{text}</Text>
    </Pressable>
  );
}

export type Pin = { key: string; title: string; date: string; anniv?: Anniversary; post?: Post; photo?: Photo };

function usePins(): { all: Pin[]; mine: Pin[] } {
  const st = useStore();
  const all: Pin[] = [
    // ピン留めできるのは、リンクして撮った写真だけ（投稿＝リンクして撮った写真なので同じもの。記念日はピン留めしない）
    ...st.links.filter((l) => l.photo).sort((a, b) => a.dayOffset - b.dayOffset)
      .filter((l, i, ls) => !l.group || ls.findIndex((x) => x.group === l.group) === i)
      .map((l) => ({ key: `l:${l.id}`, title: l.title || `${st.friend(l.with)?.name ?? ''}とリンク`, date: shortDate(l.dayOffset), photo: l.photo })),
  ];
  const mine = st.pins.map((k) => all.find((x) => x.key === k)).filter((x): x is Pin => !!x);
  return { all, mine };
}

export function PinTile({ pin, onPress, on, wide, w, flat }: { pin: Pin; onPress: () => void; on?: boolean; wide?: boolean; w?: number; flat?: boolean }) {
  const i = pin.anniv ? pin.anniv.emoji.codePointAt(0)! % PALETTE.length : 0;
  return (
    <Pressable onPress={onPress} style={[s.pin, wide && { width: '100%' }, flat && s.flat, w ? { width: w } : null, on === false && { opacity: 0.5 }]} accessibilityLabel={pin.title}>
      {pin.post || pin.photo ? <PhotoView photo={(pin.post?.photo ?? pin.photo)!} /> : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: PALETTE[i], alignItems: 'center', justifyContent: 'center' }]}>
          <View style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity: 0.18 }]} />
          <Text style={{ fontSize: 42 }}>{pin.anniv?.emoji}</Text>
        </View>
      )}
      {on && <View style={s.chk}><Text style={{ color: '#fff', fontWeight: '900', fontSize: 12 }}>✓</Text></View>}
    </Pressable>
  );
}

/**
 * 写真を上の端まで広げて、下のふちに大きな誕生日を重ねる（写真の上は白、外は数字の中に写真の続き）。写真がなければ、その人の色。
 * onAdd があれば（自分だけ）、写真がないときに「写真を入れる」を出す
 */
export function Hero({ f, onAdd, children }: { f: Friend; onAdd?: () => void; children?: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const st = useStore();
  // 今日が誕生日なら、数字が風船になる。いっしょに撮った新しい写真の色が映る
  const shot = f.id === 'me' ? undefined : photosWith(st, f.id)[0]?.photo;
  const shine: Photo[] | undefined = f.month > 0 && daysUntil(f.month, f.day) === 0 ? [...(shot ? [shot] : []), ...(f.photo ? [{ kind: 'uri', uri: f.photo } as Photo] : [])] : undefined;
  const photo = Math.round(insets.top + Math.min((width * 290) / 390, 420));
  return (
    <View>
      <BirthPhoto f={f} id={`hero_${f.id.replace(/[^a-z0-9]/gi, '')}`} width={width} photo={photo} pad={20} num={{ fit: Math.min(width - 40, 480) }} top={0.4} shine={shine} />
      <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, top: insets.top, height: photo - insets.top }}>
        {children}
        {!f.photo && onAdd && (
          <Pressable onPress={onAdd} style={s.addPhoto} hitSlop={10} accessibilityRole="button">
            <Text style={{ color: '#fff', fontSize: 16, fontWeight: '800' }}>写真を入れる</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

/** 名前・ID の行。右に押せる文字を1つ置ける */
export function NameRow({ f, right }: { f: Friend; right?: React.ReactNode }) {
  return (
    <View style={s.row}>
      <Text style={[s.b, { flexShrink: 0, maxWidth: '50%' }]} numberOfLines={1}>{f.name}</Text>
      <Text style={[s.sub, { flexShrink: 1, minWidth: 0 }]} numberOfLines={1}>@{f.handle}</Text>
      {f.month > 0 && daysUntil(f.month, f.day) === 0 && <Text style={[s.crown, { flexShrink: 0 }]} numberOfLines={1}>👑 今日が誕生日</Text>}
      <View style={{ flexGrow: 1 }} />
      {right && <View style={{ flexShrink: 0 }}>{right}</View>}
    </View>
  );
}

/** プロフィール（写真と大きな誕生日＋ピン留め）。covered=ほかの画面が前にある間 */
export default function ProfileScreen({ covered }: { covered: boolean }) {
  const [past, setPast] = useState(false); // 写真が上に隠れた（時計の色を黒に戻す）
  const st = useStore();
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const { all, mine } = usePins();
  const [picking, setPicking] = useState(false);
  const [settings, setSettings] = useState(false);
  const [part, setPart] = useState<'contact' | 'leave' | null>(null); // 設定の中で開いているところ
  const [detail, setDetail] = useState<Pin | null>(null);
  const [pw, setPw] = useState(330);
  // 続いている日数: 今日（まだなら昨日）からさかのぼって、毎日撮っている間だけ数える
  const days = new Set(st.posts.filter((p) => p.from === 'me' && !p.remote && !p.album).map((p) => p.dayOffset));
  let run = 0;
  for (let d = st.postedToday ? 0 : 1; days.has(d); d++) run++;
  const streak = st.live ? run || undefined : 5 + (st.postedToday ? 1 : 0);
  const annCount = st.annivs.filter((a) => a.who === 'me').length + st.posts.filter((p) => p.from === 'me').length + (st.live ? 0 : 48);
  const soon = () => st.show('この機能は準備中です');

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar style={covered || past ? 'dark' : 'light'} />
      <ScrollView contentContainerStyle={{ paddingBottom: 190 }} scrollEventThrottle={32} onScroll={(e) => setPast(e.nativeEvent.contentOffset.y > 230)}>
        <Hero f={st.me} onAdd={() => nav.open({ kind: 'editProfile' })}>
          {/* ヘッダー: 左にロゴ、右に友達追加・記念日・設定 */}
          <View style={s.header}>
            <View style={{ flex: 1 }}><Logo color="#fff" /></View>
            <IconBtn label="友達を追加" onPress={() => nav.open({ kind: 'addFriend' })}>
              <AddFriendGlyph color="#fff" />
            </IconBtn>
            <IconBtn label="自分の記念日" onPress={() => nav.open({ kind: 'annivs' })}>
              <Rect x={3.5} y={5} width={17} height={15} rx={3} {...ICON} /><Path d="M8 3v4M16 3v4M3.5 10h17" {...ICON} />
              <Path d="M12 18.2s-3.2-1.9-3.2-3.9a1.7 1.7 0 0 1 3.2-.8 1.7 1.7 0 0 1 3.2.8c0 2-3.2 3.9-3.2 3.9z" fill="#fff" />
            </IconBtn>
            <IconBtn label="設定" onPress={() => { if (st.live) setSettings(true); else soon(); }}>
              <Path d="M4 7h9M19 7h1M4 17h1M11 17h9" {...ICON} /><Circle cx={16} cy={7} r={2.6} {...ICON} /><Circle cx={8} cy={17} r={2.6} {...ICON} />
            </IconBtn>
          </View>
        </Hero>

        <View style={s.info}>
          <NameRow f={st.me} right={<TextBtn label="プロフィールを編集" text="編集" onPress={() => nav.open({ kind: 'editProfile' })} />} />
          {st.me.bio ? <Text style={s.bio}>{st.me.bio}</Text> : null}
          <View style={s.row}>
            <TextBtn label="友達一覧" text={`友達 ${st.friends.length}`} onPress={() => nav.open({ kind: 'friends' })} />
            <Text style={[s.sub, { flex: 1 }]} numberOfLines={1}>記念日 {annCount}{streak ? `　${streak}日連続` : ''}</Text>
            <TextBtn label="欲しいものリスト" text={`欲しいもの${st.live ? '' : ' 2'}`} onPress={soon} />
          </View>
          <View style={s.row}>
            <Text style={[s.b, { flex: 1 }]}>ピン留め</Text>
            <TextBtn label="ピン留めをえらぶ" text="えらぶ" onPress={() => setPicking(true)} />
          </View>
        </View>

        <View style={s.wall}>
          {mine.map((p) => <PinTile key={p.key} pin={p} flat onPress={() => setDetail(p)} />)}
          {mine.length < 6 && (
            <Pressable style={[s.pin, s.flat, s.add]} onPress={() => setPicking(true)} accessibilityLabel="ピン留めする">
              <Text style={{ color: C.accent, fontSize: 26 }}>＋</Text>
              <Sub style={{ fontSize: 12 }}>ピン留めする</Sub>
            </Pressable>
          )}
        </View>
      </ScrollView>

      {/* ピンをえらぶ */}
      <Sheet open={picking} onClose={() => setPicking(false)} className="max-h-[82%]">
          <View className="flex-row items-center justify-between">
            <SheetTitle>ピン留めをえらぶ</SheetTitle>
            <Badge variant="secondary"><UIText>{st.pins.length}/6</UIText></Badge>
          </View>
          <SheetDescription>プロフィールに飾る写真を最大6枚えらべます。友達のプロフィールにも表示されます</SheetDescription>
          <Separator />
          <ScrollView contentContainerStyle={{ gap: 10 }} onLayout={(e) => setPw(e.nativeEvent.layout.width)}>
            {(['リンクして撮った写真'] as const).map((h) => {
              const ls = all;
              return (
                <View key={h} style={{ gap: 8 }}>
                  <UIText className="font-bold">{h}</UIText>
                  {ls.length ? (
                    <View style={s.grid}>
                      {ls.map((x) => (
                        <PinTile key={x.key} pin={x} w={(pw - 12) / 3} on={st.pins.includes(x.key)}
                          onPress={() => { fx.tap(); if (!st.togglePin(x.key)) st.show('ピン留めは6個までです'); }} />
                      ))}
                    </View>
                  ) : <Sub>リンクして撮ると、ここにえらべるようになります</Sub>}
                </View>
              );
            })}
          </ScrollView>
          <Button size="lg" onPress={() => setPicking(false)}><UIText>完了</UIText></Button>
      </Sheet>

      <Sheet open={settings} onClose={() => { setSettings(false); setPart(null); }}>
        {part === 'contact' ? <ContactForm onClose={() => setPart(null)} /> : part === 'leave' ? <DeleteAccount onClose={() => setPart(null)} /> : <>
        <SheetTitle>設定</SheetTitle>
        <PokeSettings />
        {NEAR && <Button variant="outline" onPress={() => { setSettings(false); nav.open({ kind: 'near' }); }}><UIText>近くにいる友達のお知らせ</UIText></Button>}
        <Button variant="outline" onPress={() => { setSettings(false); st.live?.signOut(); }}><UIText>ログアウト</UIText></Button>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 18, rowGap: 6, paddingTop: 4 }}>
          <Link onPress={() => setPart('contact')}>お問い合わせ</Link>
          <Link onPress={() => openRules('terms')}>利用のルール</Link>
          <Link onPress={() => openRules('privacy')}>プライバシー</Link>
          <Link onPress={() => setPart('leave')}>アカウントを削除</Link>
        </View>
        </>}
      </Sheet>

      {/* ピンの詳細 */}
      <Sheet open={!!detail} onClose={() => setDetail(null)}>
        {detail && (
          <>
            <View style={{ alignSelf: 'center', width: '50%' }}><PinTile pin={detail} onPress={() => {}} wide /></View>
            <SheetTitle className="text-center">{detail.title}</SheetTitle>
            <View className="flex-row justify-center gap-2">
              <Badge variant="outline"><UIText>{detail.date}</UIText></Badge>
              <Badge variant="secondary"><UIText>リンクして撮った写真</UIText></Badge>
            </View>
            <Button variant="outline" onPress={() => { st.togglePin(detail.key); setDetail(null); st.show('ピンを外しました'); }}>
              <UIText>ピンを外す</UIText>
            </Button>
          </>
        )}
      </Sheet>
    </View>
  );
}

/** 自分の記念日の一覧（プロフィール右上から） */
export function MyAnnivsScreen() {
  const st = useStore();
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const mine = st.annivs.filter((a) => a.who === 'me').sort((a, b) => daysUntil(a.month, a.day) - daysUntil(b.month, b.day));
  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
      <PageHead title="自分の記念日" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 140, gap: 10 }}>
        <Sub style={{ marginBottom: 6 }}>新しい記念日は、カレンダーの上の「記念日を追加」か、日付を押して追加できます</Sub>
        <Button variant="outline" className="border-dashed border-primary" onPress={() => nav.open({ kind: 'calendar' })}>
          <UIText className="text-primary">＋ 記念日を追加</UIText>
        </Button>
        {mine.map((a) => {
          const n = daysUntil(a.month, a.day);
          return (
            <Card key={a.id} className="flex-row items-center gap-3 p-3">
              <View style={[s.aico, { backgroundColor: PALETTE[a.emoji.codePointAt(0)! % PALETTE.length] }]}><Text style={{ fontSize: 22 }}>{a.emoji}</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: C.ink, fontWeight: '800' }}>{a.title}</Text>
                <Sub>{a.month}月{a.day}日</Sub>
              </View>
              <Badge variant="gold"><UIText>{n === 0 ? '今日！' : `あと${n}日`}</UIText></Badge>
            </Card>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** 友達一覧（プロフィールの「◯友達」から） */
export function FriendListScreen() {
  const st = useStore();
  const nav = useNav();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
      <PageHead title={`友達 ${st.friends.length}人`} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 140, gap: 8 }}>
        {st.friends.map((f) => (
          <Pressable key={f.id} onPress={() => nav.open({ kind: 'profile', id: f.id })}
            className="flex-row items-center gap-3 rounded-[22px] border border-border bg-card p-3 active:opacity-80">
            <LinkAvatar f={f} size={42} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: C.ink, fontWeight: '800' }}>{f.name}</Text>
              <Sub>@{f.handle} ・ 🎂 {f.month}月{f.day}日</Sub>
            </View>
            <Text style={{ color: C.muted, fontSize: 18 }}>›</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  addPhoto: { position: 'absolute', top: '33%', alignSelf: 'center', borderWidth: 1.5, borderColor: '#fff', borderRadius: 14, paddingVertical: 11, paddingHorizontal: 18 },
  header: { flexDirection: 'row', alignItems: 'center', height: 46, paddingLeft: 20, paddingRight: 10 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  info: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 36 },
  b: { color: C.ink, fontSize: 16, fontWeight: '800' },
  sub: { color: C.muted, fontSize: 14 },
  bio: { color: C.ink, fontSize: 14, lineHeight: 21, marginBottom: 6 },
  crown: { backgroundColor: C.gold, color: '#1a1300', fontWeight: '900', fontSize: 12, borderRadius: 999, paddingVertical: 4, paddingHorizontal: 9, overflow: 'hidden' },
  wall: { flexDirection: 'row', flexWrap: 'wrap', gap: 2 },
  flat: { width: '32.9%', flexGrow: 1, maxWidth: '33%', borderRadius: 0 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pin: { width: '32.2%', aspectRatio: 3 / 4, borderRadius: 14, overflow: 'hidden', backgroundColor: C.surface },
  add: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.line, backgroundColor: 'transparent', alignItems: 'center', justifyContent: 'center', gap: 4 },
  chk: { position: 'absolute', top: 6, right: 6, width: 22, height: 22, borderRadius: 11, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  aico: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
