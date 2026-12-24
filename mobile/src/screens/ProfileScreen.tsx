import React, { useState } from 'react';
import { LinkAvatar } from '../components/LinkAvatar';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useStore } from '../store';
import { C, PALETTE } from '../theme';
import { fx } from '../fx';
import { Anniversary, daysUntil, Friend, Photo, Post, shortDate } from '../data';
import { Avatar, Logo, PhotoView, Sub } from '../components/ui';
import { useNav } from '../nav';
import { PageHead } from './MemoriesScreen';
import { Button } from '../components/nativecn/Button';
import { Card } from '../components/nativecn/Card';
import { Text as UIText } from '../components/nativecn/Text';
import { Badge } from '../components/nativecn/Badge';
import { Separator } from '../components/nativecn/Separator';
import { Sheet, SheetDescription, SheetTitle } from '../components/nativecn/Sheet';

const ICON = { stroke: C.ink, strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };

function IconBtn({ label, onPress, children }: { label: string; onPress: () => void; children: React.ReactNode }) {
  return (
    <Button variant="outline" size="icon" className="bg-card" onPress={() => { fx.tap(); onPress(); }} accessibilityLabel={label}>
      <Svg width={22} height={22} viewBox="0 0 24 24">{children}</Svg>
    </Button>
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

export function PinTile({ pin, onPress, on, wide, w }: { pin: Pin; onPress: () => void; on?: boolean; wide?: boolean; w?: number }) {
  const i = pin.anniv ? pin.anniv.emoji.codePointAt(0)! % PALETTE.length : 0;
  return (
    <Pressable onPress={onPress} style={[s.pin, wide && { width: '100%' }, w ? { width: w } : null, on === false && { opacity: 0.5 }]} accessibilityLabel={pin.title}>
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

/** BeReal風の大きなヒーロー。写真があれば写真、なければ色のグラデーション＋大きな頭文字 */
export function Hero({ f, streak, bio }: { f: Friend; streak?: number; bio?: string }) {
  const isBday = daysUntil(f.month, f.day) === 0;
  const gid = `hg_${f.id.replace(/[^a-z0-9]/gi, '')}`;
  return (
    <View style={s.hero}>
      {f.photo ? <Image source={{ uri: f.photo }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : (
        <>
          <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
            <Defs>
              <RadialGradient id={gid} cx="20%" cy="10%" r="110%">
                <Stop offset="0" stopColor="#ffffff" stopOpacity="0.55" />
                <Stop offset="0.55" stopColor={f.color} />
                <Stop offset="1" stopColor="#0b0b10" />
              </RadialGradient>
            </Defs>
            <Rect width="100%" height="100%" fill={f.color} />
            <Rect width="100%" height="100%" fill={`url(#${gid})`} />
          </Svg>
          <Text style={s.ini}>{f.name.slice(0, 1)}</Text>
        </>
      )}
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <LinearGradient id={`ov_${gid}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0.55" stopColor="#000" stopOpacity="0" />
            <Stop offset="1" stopColor="#000" stopOpacity="0.75" />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#ov_${gid})`} />
      </Svg>
      {isBday && <Text style={s.crown}>👑 今日が誕生日</Text>}
      <View style={s.over}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ color: '#fff', fontSize: 24, fontWeight: '900' }}>{f.name}</Text>
          {streak !== undefined && <Text style={s.fire}>🔥{streak}</Text>}
        </View>
        <Text style={{ color: 'rgba(255,255,255,.75)', marginTop: 2 }}>@{f.handle}{f.month ? ` ・ 🎂 ${f.month}月${f.day}日` : ''}</Text>
        {bio ? <Text style={{ color: '#fff', marginTop: 6, lineHeight: 20 }}>{bio}</Text> : null}
      </View>
    </View>
  );
}

/** プロフィール（BeReal風の大きなヒーロー＋ピン留め）。試作版と同じ作り */
export default function ProfileScreen() {
  const st = useStore();
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const { all, mine } = usePins();
  const [picking, setPicking] = useState(false);
  const [settings, setSettings] = useState(false);
  const [detail, setDetail] = useState<Pin | null>(null);
  const [pw, setPw] = useState(330);
  // 続いている日数: 今日（まだなら昨日）からさかのぼって、毎日撮っている間だけ数える
  const days = new Set(st.posts.filter((p) => p.from === 'me' && !p.remote).map((p) => p.dayOffset));
  let run = 0;
  for (let d = st.postedToday ? 0 : 1; days.has(d); d++) run++;
  const streak = st.live ? run || undefined : 5 + (st.postedToday ? 1 : 0);
  const annCount = st.annivs.filter((a) => a.who === 'me').length + st.posts.filter((p) => p.from === 'me').length + (st.live ? 0 : 48);
  const soon = () => st.show('この機能は準備中です');

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 6, paddingHorizontal: 16, paddingBottom: 190, gap: 12 }}>
        {/* ヘッダー: 左に友達追加、真ん中にロゴ、右に記念日と設定 */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
          <IconBtn label="友達を追加" onPress={() => nav.open({ kind: 'addFriend' })}>
            <Circle cx={10} cy={8} r={3.5} {...ICON} /><Path d="M3.5 19c.8-3.4 3.4-5 6.5-5s5.7 1.6 6.5 5M18.5 8v6M15.5 11h6" {...ICON} />
          </IconBtn>
          <Logo />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <IconBtn label="自分の記念日" onPress={() => nav.open({ kind: 'annivs' })}>
              <Rect x={3.5} y={5} width={17} height={15} rx={3} {...ICON} /><Path d="M8 3v4M16 3v4M3.5 10h17" {...ICON} />
              <Path d="M12 18.2s-3.2-1.9-3.2-3.9a1.7 1.7 0 0 1 3.2-.8 1.7 1.7 0 0 1 3.2.8c0 2-3.2 3.9-3.2 3.9z" fill={C.ink} />
            </IconBtn>
            <IconBtn label="設定" onPress={() => { if (st.live) setSettings(true); else soon(); }}>
              <Circle cx={12} cy={12} r={3} {...ICON} />
              <Path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" {...ICON} />
            </IconBtn>
          </View>
        </View>

        <Hero f={st.me} streak={streak} bio={st.me.bio} />
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 16 }}>
          <Pressable onPress={() => nav.open({ kind: 'friends' })} accessibilityLabel="友達一覧">
            <Text style={s.meta}><Text style={s.metaB}>{st.friends.length}</Text> 友達 ›</Text>
          </Pressable>
          <Text style={s.meta}><Text style={s.metaB}>{annCount}</Text> 記念日</Text>
        </View>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button variant="outline" className="flex-1 h-11 rounded-xl" onPress={() => nav.open({ kind: 'editProfile' })}><UIText className="text-sm">プロフィールを編集</UIText></Button>
          <Button variant="outline" className="flex-1 h-11 rounded-xl" onPress={soon}><UIText className="text-sm">🎁 欲しいものリスト{st.live ? '' : ' 2'}</UIText></Button>
        </View>

        {/* ピン留め */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
          <Text style={{ color: C.ink, fontSize: 18, fontWeight: '800' }}>ピン留め</Text>
          <Button variant="outline" size="sm" className="h-9 px-4" onPress={() => setPicking(true)}><UIText className="text-sm">えらぶ</UIText></Button>
        </View>
        <View style={s.grid}>
          {mine.map((p) => <PinTile key={p.key} pin={p} onPress={() => setDetail(p)} />)}
          {mine.length < 6 && (
            <Pressable style={[s.pin, s.add]} onPress={() => setPicking(true)} accessibilityLabel="ピン留めする">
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

      <Sheet open={settings} onClose={() => setSettings(false)}>
        <SheetTitle>設定</SheetTitle>
        <Button variant="outline" onPress={() => { setSettings(false); st.live?.signOut(); }}><UIText>ログアウト</UIText></Button>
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
  hero: { width: '100%', aspectRatio: 1, borderRadius: 26, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  ini: { color: 'rgba(255,255,255,.92)', fontSize: 170, fontWeight: '900', lineHeight: 190, marginBottom: '14%' },
  crown: { position: 'absolute', top: 14, left: 14, backgroundColor: C.gold, color: '#1a1300', fontWeight: '900', fontSize: 12, borderRadius: 999, paddingVertical: 5, paddingHorizontal: 10, overflow: 'hidden' },
  over: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 18, paddingBottom: 16 },
  fire: { color: '#fff', fontWeight: '800', fontSize: 15, backgroundColor: 'rgba(255,255,255,.16)', borderRadius: 999, paddingVertical: 3, paddingHorizontal: 9, overflow: 'hidden' },
  meta: { color: C.muted, fontSize: 13 },
  metaB: { color: C.ink, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pin: { width: '32.2%', aspectRatio: 3 / 4, borderRadius: 14, overflow: 'hidden', backgroundColor: C.surface },
  add: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.line, backgroundColor: 'transparent', alignItems: 'center', justifyContent: 'center', gap: 4 },
  chk: { position: 'absolute', top: 6, right: 6, width: 22, height: 22, borderRadius: 11, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  aico: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
