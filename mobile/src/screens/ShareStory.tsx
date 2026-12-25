import React, { useRef, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { Asset, requestPermissionsAsync } from 'expo-media-library';
import Svg, { Circle } from 'react-native-svg';
import { useStore } from '../store';
import { C } from '../theme';
import { fx } from '../fx';
import { dateOf, Friend, Post } from '../data';
import { Together, togetherRatio } from '../components/ui';
import { FlipMovieView } from '../components/FlipMovieView';
import { Button } from '../components/nativecn/Button';
import { Badge } from '../components/nativecn/Badge';
import { Text as UIText } from '../components/nativecn/Text';

type Frame = 'flip' | 'film' | 'ticket' | 'polaroid';
const FRAMES: { id: Frame; label: string }[] = [
  // 動画は canvas で作るので、Web版だけ
  ...(Platform.OS === 'web' ? [{ id: 'flip' as const, label: '裏返る動画' }] : []),
  { id: 'film', label: 'フィルム' },
  { id: 'ticket', label: 'チケット' },
  { id: 'polaroid', label: 'ポラロイド' },
];

/** Linx の2つの輪（シェア画像に入れる小さいロゴ） */
function Mark({ color = '#fff', size = 14 }: { color?: string; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Svg width={size * 1.6} height={size} viewBox="0 0 32 20">
        <Circle cx={11} cy={10} r={7.5} stroke={color} strokeWidth={2.6} fill="none" />
        <Circle cx={21} cy={10} r={7.5} stroke={C.blue} strokeWidth={2.6} fill="none" />
      </Svg>
      <Text style={{ color, fontWeight: '900', fontSize: size, letterSpacing: -0.3 }}>linx</Text>
    </View>
  );
}

/** 撮った写真を、インスタのストーリーに合う縦長（9:16）の1枚にしてシェアする */
export function ShareStory({ post, onClose }: { post: Post | null; onClose: () => void }) {
  const st = useStore();
  const insets = useSafeAreaInsets();
  const shot = useRef<React.ComponentRef<typeof View>>(null);
  const [frame, setFrame] = useState<Frame>(FRAMES[0].id);
  const [count, setCount] = useState(false); // 回数は2人だけの情報なので、入れるのは自分でオンにしたときだけ
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [movie, setMovie] = useState<File | null>(null);
  if (!post) return null;
  const tell = (t: string) => { setNote(t); st.show(t); };

  const others = [post.from, ...post.with].filter((id) => id !== 'me').map(st.friend).filter((f): f is Friend => !!f);
  const names = ['あなた', ...others.map((f) => f.name)];
  const labels = post.photo.kind === 'composite' ? names : undefined;
  const d = dateOf(post.dayOffset);
  const y = d.getFullYear(), m = d.getMonth() + 1, dd = d.getDate();
  const title = post.title || 'きょうの投稿';
  const countText = post.remote ? 'とおくから' : others.map((f) => `${f.name}と${Math.max(1, st.history(f.id).length)}回目`).join('・');
  const solo = others.length === 0;

  const capture = async () => captureRef(shot, { format: 'png', quality: 1, width: 1080, height: 1920, result: 'tmpfile' });
  const onShare = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const uri = await capture();
      if (Platform.OS !== 'web' && (await Sharing.isAvailableAsync())) {
        fx.tap();
        await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: '共有' });
      } else {
        tell('ここではシェアできません。スマホのアプリで試してね');
      }
    } catch {
      tell('ここではシェアできません。スマホのアプリで試してね');
    } finally { setBusy(false); }
  };
  const onSave = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (Platform.OS === 'web') throw new Error('web');
      const perm = await requestPermissionsAsync(true);
      if (!perm.granted) { tell('写真への保存が許可されていません'); return; }
      await Asset.create(await capture());
      fx.pop();
      tell('カメラロールに保存しました');
    } catch {
      tell('ここでは保存できません。スマホのアプリで試してね');
    } finally { setBusy(false); }
  };

  // 動画: 共有のボタンを押したときに、もうできているファイルを渡す（作りながらだと、スマホが共有を止めてしまう）
  const saveMovie = (f: File) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(f);
    a.download = f.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    tell('動画を保存しました');
  };
  const shareMovie = async (f: File) => {
    fx.tap();
    if (!navigator.canShare?.({ files: [f] })) { saveMovie(f); return; }
    try { await navigator.share({ files: [f] }); } catch (e) { if ((e as Error).name !== 'AbortError') tell('共有できませんでした。「動画を保存」から試してね'); }
  };

  // 縦に長いときは、カードからはみ出さない幅まで小さくする（ratio=いちばん縦長にしてよい形）
  const photo = (ratio: number) => (
    <Together photo={post.photo} labels={labels} style={{ width: `${Math.min(1, togetherRatio(post.photo) / ratio) * 100}%`, alignSelf: 'center' }} />
  );

  let body: React.ReactNode;
  if (frame === 'flip') {
    body = <FlipMovieView key={post.id} post={post} names={[st.me.name, ...names.slice(1)].join('・')} onFile={setMovie} onFail={() => tell('このスマホでは動画を作れませんでした')} />;
  } else if (frame === 'film') {
    const holes = (k: string) => (
      <View style={s.holes}>{Array.from({ length: 9 }, (_, i) => <View key={k + i} style={s.hole} />)}</View>
    );
    body = (
      <View style={[s.card, { backgroundColor: '#0c0c0e', paddingHorizontal: 0, paddingTop: 20 }]}>
        <View style={{ marginHorizontal: 16, marginBottom: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Mark />
          <Text style={s.filmMono}>LINX 400</Text>
        </View>
        {holes('t')}
        <View style={{ paddingHorizontal: 10 }}>
          <View style={{ borderRadius: 4, overflow: 'hidden' }}>{photo(0.84)}</View>
          <Text style={s.stamp}>{`'${String(y).slice(2)} ${m} ${dd}`}</Text>
        </View>
        {holes('b')}
        <View style={{ paddingHorizontal: 20, marginTop: 14, gap: 4 }}>
          <Text style={{ color: '#fff', fontSize: 20, fontWeight: '900' }}>{title}</Text>
          <Text style={{ color: 'rgba(255,255,255,.65)', fontSize: 12 }}>{names.join(' × ')}</Text>
          {count && !solo && <Text style={{ color: C.blue, fontSize: 11, fontWeight: '800' }}>{countText}</Text>}
        </View>
      </View>
    );
  } else if (frame === 'ticket') {
    body = (
      <View style={[s.card, { backgroundColor: C.navy, justifyContent: 'center' }]}>
        <View style={s.ticket}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={s.tkHead}>LINK TICKET</Text>
            <Mark color="#1b2140" size={12} />
          </View>
          <View style={{ borderRadius: 10, overflow: 'hidden' }}>{photo(4 / 5)}</View>
          <View style={s.perf}>
            <View style={[s.notch, { left: -26 }]} />
            <View style={{ flex: 1, borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: '#c9c2b0' }} />
            <View style={[s.notch, { right: -26 }]} />
          </View>
          <View style={{ flexDirection: 'row', gap: 14 }}>
            <View style={{ flex: 1 }}><Text style={s.tkL}>DATE</Text><Text style={s.tkV}>{y}.{m}.{dd}</Text></View>
            <View style={{ flex: 2 }}><Text style={s.tkL}>WITH</Text><Text style={s.tkV} numberOfLines={1}>{names.join('・')}</Text></View>
          </View>
          <View><Text style={s.tkL}>TITLE</Text><Text style={[s.tkV, { fontSize: 15 }]} numberOfLines={1}>{title}</Text></View>
          {count && !solo && <View><Text style={s.tkL}>LINK</Text><Text style={s.tkV}>{countText}</Text></View>}
          <View style={{ flexDirection: 'row', gap: 2, height: 22, marginTop: 2 }}>
            {Array.from({ length: 38 }, (_, i) => <View key={i} style={{ width: (i * 7) % 3 + 1, backgroundColor: '#1b2140' }} />)}
          </View>
        </View>
      </View>
    );
  } else {
    const c = others[0]?.color ?? C.blue;
    body = (
      <View style={[s.card, { backgroundColor: c, justifyContent: 'center' }]}>
        <View style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity: 0.25 }]} />
        <View style={{ position: 'absolute', top: 22, left: 0, right: 0, alignItems: 'center' }}><Mark /></View>
        <View style={s.pola}>
          <View style={{ borderRadius: 2, overflow: 'hidden' }}>{photo(4 / 5)}</View>
          <View style={{ paddingTop: 12, paddingHorizontal: 4, gap: 2 }}>
            <Text style={{ color: '#222', fontSize: 18, fontWeight: '800', fontStyle: 'italic' }}>{title}</Text>
            <Text style={{ color: '#777', fontSize: 11 }}>{y}.{m}.{dd} ・ {names.join(' & ')}</Text>
            {count && !solo && <Text style={{ color: C.navy, fontSize: 10, fontWeight: '800' }}>{countText}</Text>}
          </View>
        </View>
      </View>
    );
  }

  return (
    <Modal visible animationType="slide" onRequestClose={onClose} presentationStyle="fullScreen">
      <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
        <View style={s.head}>
          <Text style={{ color: C.ink, fontWeight: '800', fontSize: 16 }}>シェアする</Text>
        </View>
        <ScrollView contentContainerStyle={{ alignItems: 'center', paddingHorizontal: 16, paddingBottom: insets.bottom + 24, gap: 14 }}>
          {/* この中がそのまま 1080×1920 の画像になる */}
          <View ref={shot} collapsable={false} style={[s.canvas, frame === 'flip' && { borderWidth: 1, borderColor: C.line, backgroundColor: C.surface }]}>{body}</View>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
            {FRAMES.map((f) => (
              <Pressable key={f.id} onPress={() => { fx.tap(); if (f.id === frame) return; setFrame(f.id); setNote(null); setMovie(null); }} accessibilityState={{ selected: frame === f.id }}
                className={frame === f.id ? 'rounded-full bg-primary px-4 py-2' : 'rounded-full border border-border bg-card px-4 py-2'}>
                <UIText className={frame === f.id ? 'text-sm font-bold text-primary-foreground' : 'text-sm font-bold'}>{f.label}</UIText>
              </Pressable>
            ))}
          </View>
          {frame === 'flip' && <UIText className="text-center text-xs text-muted-foreground">裏で見えるのは、あなたの顔だけです</UIText>}
          {!solo && frame !== 'flip' && (
            <Pressable onPress={() => { fx.tap(); setCount(!count); }} accessibilityRole="switch" accessibilityState={{ checked: count }}
              className="flex-row items-center gap-2">
              <Badge variant={count ? 'default' : 'outline'}><UIText>{count ? '✓ 回数を入れる' : '回数を入れる'}</UIText></Badge>
              <UIText className="text-xs text-muted-foreground">ふだんは2人だけに見える情報です</UIText>
            </Pressable>
          )}
          <View style={{ width: '100%', gap: 8 }}>
            {frame === 'flip' ? <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button variant="outline" size="lg" className="flex-1" onPress={() => movie && saveMovie(movie)} disabled={!movie}><UIText>動画を保存</UIText></Button>
              <Button size="lg" className="flex-1" onPress={() => movie && shareMovie(movie)} disabled={!movie}><UIText>{movie ? '共有' : '動画を作っています…'}</UIText></Button>
            </View> : <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button variant="outline" size="lg" className="flex-1" onPress={onSave} disabled={busy}><UIText>画像を保存</UIText></Button>
              <Button size="lg" className="flex-1" onPress={onShare} disabled={busy}><UIText>共有</UIText></Button>
            </View>}
            <Button variant="ghost" onPress={onClose}><UIText className="text-muted-foreground">閉じる</UIText></Button>
            {note && <UIText className="text-center text-sm text-muted-foreground">{note}</UIText>}
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, height: 50 },
  canvas: { width: '78%', aspectRatio: 9 / 16, borderRadius: 18, overflow: 'hidden', backgroundColor: '#000' },
  card: { flex: 1, padding: 18 },
  holes: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 8 },
  hole: { width: 12, height: 8, borderRadius: 2, backgroundColor: '#2a2a2e' },
  filmMono: { color: '#f5a623', fontSize: 10, fontWeight: '800', letterSpacing: 2 },
  stamp: { position: 'absolute', right: 20, top: 6, color: '#ff9a3c', fontSize: 15, fontWeight: '700', letterSpacing: 1.5, textShadowColor: '#ff5a00', textShadowRadius: 6 },
  ticket: { backgroundColor: '#f6f1e4', borderRadius: 16, padding: 14, gap: 10 },
  tkHead: { color: '#1b2140', fontWeight: '900', fontSize: 13, letterSpacing: 3 },
  perf: { flexDirection: 'row', alignItems: 'center', height: 16 },
  notch: { position: 'absolute', width: 20, height: 20, borderRadius: 10, backgroundColor: C.navy },
  tkL: { color: '#8a8270', fontSize: 8.5, fontWeight: '800', letterSpacing: 1.5 },
  tkV: { color: '#1b2140', fontSize: 12, fontWeight: '800', marginTop: 1 },
  pola: { backgroundColor: '#fbfaf7', padding: 12, paddingBottom: 18, borderRadius: 3, transform: [{ rotate: '-3deg' }],
    shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 10 },
});
