import React, { useState } from 'react';
import { DeletePost } from '../components/DeletePost';
import { LinkAvatar } from '../components/LinkAvatar';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { photosWith, useStore } from '../store';
import { C } from '../theme';
import { daysUntil, LinkRecord, longDate, shortDate } from '../data';
import { BirthdayStory } from './BirthdayStory';
import { RemoteMark } from './RemoteLink';
import { Button } from '../components/nativecn/Button';
import { Card } from '../components/nativecn/Card';
import { fx } from '../fx';
import { Badge } from '../components/nativecn/Badge';
import { Text as UIText } from '../components/nativecn/Text';
import { Avatar, PhotoView, Sub, Together } from '../components/ui';
import { useNav } from '../nav';

/** onTitle があると、まん中の題名を押せる（label は読み上げ用） */
export function PageHead({ title, right, onTitle, label, room }: { title: string; /** 右のボタンが多いときの、その幅。名前は重ならないように左に寄せる */ room?: number; right?: React.ReactNode; onTitle?: () => void; label?: string }) {
  const nav = useNav();
  return (
    <View style={s.head}>
      <Pressable onPress={nav.back} hitSlop={12} style={s.back} accessibilityLabel="戻る"><Text style={{ color: C.ink, fontSize: 22 }}>‹</Text></Pressable>
      <View pointerEvents={onTitle ? 'box-none' : 'none'} style={{ position: 'absolute', left: 64, right: room ?? 64, alignItems: room ? 'flex-start' : 'center' }}>
        <Pressable disabled={!onTitle} onPress={onTitle} accessibilityRole={onTitle ? 'button' : undefined} accessibilityLabel={label}
          style={({ pressed }) => ({ maxWidth: '100%', minHeight: 44, minWidth: 64, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
          <Text numberOfLines={1} style={{ textAlign: room ? 'left' : 'center', color: C.ink, fontWeight: '800', fontSize: 16 }}>{title}</Text>
        </Pressable>
      </View>
      {right ?? <View style={{ width: 38 }} />}
    </View>
  );
}

/** その人との思い出: リンクして撮った写真を3列で並べる（新しい順）。押すと拡大 */
export default function MemoriesScreen({ id }: { id: string }) {
  const st = useStore();
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState<number | null>(null);
  const [gw, setGw] = useState(390);
  const tw = (gw - 4) / 3;
  const f = st.friend(id);
  if (!f) return null;
  const h = photosWith(st, id);
  const first = h[h.length - 1];
  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
      <PageHead title={`${f.name}との思い出`} />
      <ScrollView contentContainerStyle={{ paddingBottom: 140, gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 }}>
          <Pressable onPress={() => nav.open({ kind: 'profile', id })} accessibilityLabel={`${f.name}のプロフィール`}><LinkAvatar f={f} size={52} /></Pressable>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ color: C.ink, fontWeight: '800', fontSize: 17 }}>{f.name}</Text>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              <Badge variant="secondary"><UIText>{h.length}枚</UIText></Badge>
              {first && <Badge variant="outline"><UIText>はじめて {longDate(first.dayOffset)}</UIText></Badge>}
            </View>
          </View>
        </View>
        <WishSection id={id} />
        {h.length ? (
          <View style={s.grid} onLayout={(e) => setGw(e.nativeEvent.layout.width)}>
            {h.map((x, i) => (
              <Pressable key={x.id} style={[s.tile, { width: tw }]} onPress={() => { fx.tap(); setOpen(i); }}
                accessibilityLabel={`${shortDate(x.dayOffset)} ${x.title || 'きょうの投稿'}。押すと拡大`}>
                {x.photo && <PhotoView photo={x.photo} emojiSize={40} />}
                <Text style={s.date}>{shortDate(x.dayOffset)}</Text>
                {x.remote && <View style={s.far}><RemoteMark size={13} color="#fff" ink="#fff" /></View>}
              </Pressable>
            ))}
          </View>
        ) : <Sub style={{ textAlign: 'center', marginTop: 30 }}>まだ写真がありません。会ったらリンクして撮ろう</Sub>}
      </ScrollView>
      <Viewer items={h} index={open} names={f.name} onIndex={setOpen} />
    </View>
  );
}

/** 誕生日の寄せ書き（送ったあとはきょうの上から消えて、ここで見られる） */
function WishSection({ id }: { id: string }) {
  const st = useStore();
  const [open, setOpen] = useState(false);
  const f = st.friend(id);
  if (!f) return null;
  const n = daysUntil(f.month, f.day);
  const ws = st.wishes[id] || [];
  const mine = ws.some((w) => w.from === 'me');
  if (n > 2 && !ws.length) return null;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 }}>
        <Text style={{ color: C.ink, fontWeight: '800', fontSize: 16 }}>🎂 誕生日の寄せ書き <Text style={{ color: C.muted, fontWeight: '600', fontSize: 13 }}>{ws.length}件</Text></Text>
        <Button size="sm" variant={mine ? 'outline' : 'default'} className="h-8 px-3" onPress={() => { fx.tap(); setOpen(true); }}>
          <UIText className="text-xs">{mine ? 'ストーリーで見る' : n === 0 ? '寄せ書きを送る' : '寄せ書きを予約'}</UIText>
        </Button>
      </View>
      {ws.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
          {[...ws].sort((a, b) => Number(b.from === 'me') - Number(a.from === 'me')).map((w) => (
            <Card key={w.id} className={w.from === 'me' ? 'w-44 gap-1 border-primary p-3' : 'w-44 gap-1 p-3'}>
              <Text style={{ color: C.ink, fontWeight: '800', fontSize: 12 }}>{w.stamp} {w.from === 'me' ? 'あなた' : st.friend(w.from)?.name}</Text>
              <Text style={{ color: C.ink, fontSize: 13 }} numberOfLines={3}>{w.text}</Text>
            </Card>
          ))}
        </ScrollView>
      )}
      <BirthdayStory people={[f]} start={open ? 0 : null} onClose={() => setOpen(false)} />
    </View>
  );
}

/** 写真を大きく見る。左右を押すか矢印で前後へ */
function Viewer({ items, index, names, onIndex }: { items: LinkRecord[]; index: number | null; names: string; onIndex: (i: number | null) => void }) {
  const insets = useSafeAreaInsets();
  if (index === null) return null;
  const x = items[index];
  if (!x) return null;
  const go = (d: number) => { const n = index + d; if (n >= 0 && n < items.length) { fx.tap(); onIndex(n); } };
  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => onIndex(null)}>
      <StatusBar style="light" />
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,.94)', paddingTop: insets.top + 6, paddingBottom: insets.bottom + 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, height: 46 }}>
          <UIText className="text-sm text-white/70">{index + 1} / {items.length}</UIText>
          <Pressable onPress={() => onIndex(null)} hitSlop={12} accessibilityLabel="閉じる"><Text style={{ color: '#fff', fontSize: 26 }}>×</Text></Pressable>
        </View>
        <View style={{ flex: 1, justifyContent: 'center' }}>
          {x.photo && <Together photo={x.photo} />}
          <View style={[StyleSheet.absoluteFill, { flexDirection: 'row' }]}>
            <Pressable style={{ flex: 1 }} onPress={() => go(-1)} accessibilityLabel="前の写真" />
            <Pressable style={{ flex: 1 }} onPress={() => go(1)} accessibilityLabel="次の写真" />
          </View>
        </View>
        <View style={{ paddingHorizontal: 20, paddingTop: 14, gap: 4 }}>
          <Text style={{ color: '#fff', fontSize: 20, fontWeight: '900' }}>
            <Text style={{ color: '#fff' }}>{shortDate(x.dayOffset)}</Text>
            <Text style={{ color: 'rgba(255,255,255,.5)' }}>  |  </Text>
            {x.title || 'きょうの投稿'}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
            <Sub style={{ color: 'rgba(255,255,255,.65)', flex: 1 }}>{longDate(x.dayOffset)} ・ あなたと{names}{x.remote ? ' ・ とおくから' : ''}</Sub>
            {x.postId && <DeletePost id={x.postId} color="rgba(255,255,255,.65)" onDone={() => onIndex(null)} />}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, height: 52 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 2 },
  tile: { aspectRatio: 3 / 4, overflow: 'hidden', backgroundColor: C.surface },
  date: { position: 'absolute', left: 6, bottom: 5, color: '#fff', fontSize: 11, fontWeight: '800', textShadowColor: '#000', textShadowRadius: 4 },
  far: { position: 'absolute', right: 6, bottom: 6 },
  back: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
});
