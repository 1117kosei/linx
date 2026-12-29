import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ALBUM_SHOTS, type LinkRecord, shortDate } from '../data';
import { albumDone, allShots, shotKey, useStore } from '../store';
import { useNav } from '../nav';
import { fx } from '../fx';
import { C } from '../theme';
import { PhotoView } from '../components/ui';
import { PageHead } from './MemoriesScreen';

const COLS = 3, GAP = 6;

/** 誕生日の日に、友達と撮った写真を何枚かまとめて「今日」にのせるページ。寄せ書きでもらった写真は、はじめから選んである */
export default function AlbumScreen() {
  const st = useStore();
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const [gw, setGw] = useState(0);
  // もらった写真を先に。1人の写真ばかりにならないように、1人1枚ずつ順に取る。開いたときの並びのまま使う
  const [{ all, got }] = useState(() => {
    const byWish = (st.wishes.me ?? []).map((w) => (w.shots ?? []).filter((x) => x.photo));
    const gifts = Array.from({ length: Math.max(0, ...byWish.map((x) => x.length)) }, (_, k) => byWish.flatMap((x) => x[k] ?? [])).flat();
    const had = new Set<string>(), once = (x: LinkRecord) => !had.has(shotKey(x)) && !!had.add(shotKey(x));
    const first = gifts.filter(once);
    return { all: [...first, ...allShots(st).filter(once)], got: first.length };
  });
  const [picks, setPicks] = useState<string[]>(() => all.slice(0, Math.min(got, ALBUM_SHOTS)).map(shotKey));
  const [busy, setBusy] = useState(false);
  const tile = (gw - GAP * (COLS - 1)) / COLS;
  const toggle = (k: string) => {
    if (picks.includes(k)) { fx.tap(); setPicks(picks.filter((x) => x !== k)); return; }
    if (picks.length >= ALBUM_SHOTS) { st.show(`写真は${ALBUM_SHOTS}枚までです`); return; }
    fx.tap();
    setPicks([...picks, k]);
  };
  const post = async () => {
    if (!picks.length || busy) return;
    setBusy(true);
    const ok = await st.postAlbum(picks.flatMap((k) => all.find((x) => shotKey(x) === k) ?? []));
    setBusy(false);
    if (!ok) { if (albumDone(st)) nav.back(); return; }
    fx.sent();
    st.show('今日にのせました');
    nav.back();
  };
  const grid = (xs: LinkRecord[]) => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GAP }}>
      {xs.map((x) => {
        const n = picks.indexOf(shotKey(x));
        return (
          <Pressable key={shotKey(x)} onPress={() => toggle(shotKey(x))} style={{ width: tile, height: tile / 0.75, overflow: 'hidden', borderRadius: 8 }}
            accessibilityRole="checkbox" accessibilityState={{ checked: n >= 0 }} accessibilityLabel={`${st.friend(x.with)?.name ?? ''} ${shortDate(x.dayOffset)}`}>
            <PhotoView photo={x.photo!} />
            <Text style={s.who} numberOfLines={1}>{st.friend(x.with)?.name}</Text>
            {n >= 0 && <View pointerEvents="none" style={s.on} />}
            <View pointerEvents="none" style={[s.no, n >= 0 && { backgroundColor: C.ink }]}>{n >= 0 && <Text style={{ color: '#fff', fontSize: 13, fontWeight: '800' }}>{n + 1}</Text>}</View>
          </Pressable>
        );
      })}
    </View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: C.surface2, paddingTop: insets.top }}>
      <PageHead title="今日にのせる" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24 }}>
        <View style={{ gap: 12 }} onLayout={(e) => setGw(e.nativeEvent.layout.width)}>
          {got > 0 && <><Text style={s.head}>もらった写真</Text>{grid(all.slice(0, got))}</>}
          {all.length > got && <><Text style={[s.head, got > 0 && { marginTop: 14 }]}>{got ? 'ほかの写真' : '友達との写真'}</Text>{grid(all.slice(got))}</>}
        </View>
      </ScrollView>
      <View style={{ paddingHorizontal: 20, paddingTop: 10, gap: 4, paddingBottom: Math.max(insets.bottom, 10) }}>
        <Pressable onPress={post} disabled={!picks.length || busy} accessibilityRole="button" style={({ pressed }) => [s.send, { opacity: !picks.length || busy ? 0.35 : pressed ? 0.8 : 1 }]}>
          <Text style={{ color: '#fff', fontSize: 16, fontWeight: '800' }}>{picks.length ? `${picks.length}枚をのせる` : 'のせる'}</Text>
        </Pressable>
        <Pressable onPress={() => { fx.tap(); nav.back(); }} style={{ height: 48, alignItems: 'center', justifyContent: 'center' }} accessibilityRole="button">
          <Text style={{ color: C.ink, fontSize: 15, fontWeight: '700' }}>自分だけで見る</Text>
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  head: { color: C.ink, fontSize: 17, fontWeight: '800' },
  who: { position: 'absolute', left: 7, right: 7, bottom: 5, color: '#fff', fontSize: 12, fontWeight: '800', textShadowColor: 'rgba(0,0,0,.6)', textShadowRadius: 5, textShadowOffset: { width: 0, height: 0 } },
  on: { ...StyleSheet.absoluteFill, borderWidth: 3, borderColor: C.ink, borderRadius: 8 },
  no: { position: 'absolute', right: 7, top: 7, width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: '#fff', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,.25)' },
  send: { height: 54, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: C.ink },
});
