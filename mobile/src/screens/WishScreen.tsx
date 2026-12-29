import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { daysUntil, shortDate, WISH_SHOTS, WISH_TEXT } from '../data';
import { photosWith, useStore } from '../store';
import { useNav } from '../nav';
import { fx } from '../fx';
import { C } from '../theme';
import { PhotoView } from '../components/ui';
import { CardBack, wishSize } from '../components/WishCard';
import { PageHead } from './MemoriesScreen';

const COLS = 3, GAP = 6;

/** 誕生日の寄せ書きを書くページ。写真のうらに言葉を書いて、ふたりで撮った思い出の写真を何枚か添える。誕生日の前に送ると当日に届く。もう送ってあれば書き直せる */
export default function WishScreen({ id }: { id: string }) {
  const st = useStore();
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const f = st.friend(id);
  const sent = (st.wishes[id] || []).find((w) => w.from === 'me');
  const [text, setText] = useState(sent?.text ?? '');
  const [picks, setPicks] = useState<string[]>(() => sent?.shots?.map((x) => x.id) ?? []);
  const [gw, setGw] = useState(width - 40);
  if (!f) return null;
  const n = daysUntil(f.month, f.day);
  const all = photosWith(st, id);
  const tile = (gw - GAP * (COLS - 1)) / COLS;
  const toggle = (x: string) => {
    if (picks.includes(x)) { fx.tap(); setPicks(picks.filter((k) => k !== x)); return; }
    if (picks.length >= WISH_SHOTS) { st.show(`写真は${WISH_SHOTS}枚までです`); return; }
    fx.tap();
    setPicks([...picks, x]);
  };
  const ok = !!text.trim() || picks.length > 0;
  const send = () => {
    if (!ok) return;
    st.addWish(id, sent?.stamp ?? '🎂', text.trim() || 'おめでとう！', picks.flatMap((k) => all.find((x) => x.id === k) ?? []));
    fx.sent();
    st.show(n === 0 ? `${f.name}に送りました` : `${f.name}の誕生日に届きます`);
    nav.back();
  };
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.surface2, paddingTop: insets.top }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <PageHead title={`${f.name}への寄せ書き`} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24, gap: 24 }}>
        <View style={{ height: 250 }}>
          <CardBack from={st.me} name={st.me.name}>
            <TextInput value={text} onChangeText={setText} multiline maxLength={WISH_TEXT} placeholder={`${f.name}へのメッセージ`} placeholderTextColor="#8A8A86" accessibilityLabel={`${f.name}へのメッセージ`}
              style={[s.input, text ? wishSize(text.padEnd(25)) : wishSize(' '.repeat(25))]} />
          </CardBack>
        </View>
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={s.head}>思い出の写真を添える</Text>
            {all.length > 0 && <Text style={s.sub}>{picks.length}/{WISH_SHOTS}枚</Text>}
          </View>
          <Text style={s.sub}>{all.length ? `写真は${f.name}だけに届きます（${f.name}が「今日」にのせると、友達にも見えます）。メッセージは${f.name}の友達にも見えます` : `${f.name}とリンクして撮ると、その写真を添えられます`}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GAP }} onLayout={(e) => setGw(e.nativeEvent.layout.width)}>
            {all.map((x) => {
              const k = picks.indexOf(x.id);
              return (
                <Pressable key={x.id} onPress={() => toggle(x.id)} style={{ width: tile, height: tile / 0.75, overflow: 'hidden', borderRadius: 8 }}
                  accessibilityRole="checkbox" accessibilityState={{ checked: k >= 0 }} accessibilityLabel={`${shortDate(x.dayOffset)} ${x.title || 'ふたりの写真'}`}>
                  <PhotoView photo={x.photo!} />
                  <Text style={s.date}>{shortDate(x.dayOffset)}</Text>
                  {k >= 0 && <View pointerEvents="none" style={s.on} />}
                  <View pointerEvents="none" style={[s.no, k >= 0 && { backgroundColor: C.ink }]}>{k >= 0 && <Text style={{ color: '#fff', fontSize: 13, fontWeight: '800' }}>{k + 1}</Text>}</View>
                </Pressable>
              );
            })}
          </View>
        </View>
      </ScrollView>
      <View style={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: Math.max(insets.bottom, 10) + 10 }}>
        <Pressable onPress={send} disabled={!ok} accessibilityRole="button" accessibilityState={{ disabled: !ok }} style={({ pressed }) => [s.send, { opacity: !ok ? 0.35 : pressed ? 0.8 : 1 }]}>
          <Text style={{ color: '#fff', fontSize: 16, fontWeight: '800' }}>{sent ? '書き直して送る' : n === 0 ? `${f.name}に送る` : '送る（誕生日に届く）'}</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  input: { flex: 1, color: C.ink, fontWeight: '800', padding: 0, textAlignVertical: 'top', outlineWidth: 0 },
  head: { color: C.ink, fontSize: 17, fontWeight: '800' },
  sub: { color: C.muted, fontSize: 13, lineHeight: 19 },
  date: { position: 'absolute', left: 7, bottom: 5, color: '#fff', fontSize: 12, fontWeight: '800', textShadowColor: 'rgba(0,0,0,.6)', textShadowRadius: 5, textShadowOffset: { width: 0, height: 0 } },
  on: { ...StyleSheet.absoluteFill, borderWidth: 3, borderColor: C.ink, borderRadius: 8 },
  no: { position: 'absolute', right: 7, top: 7, width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: '#fff', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,.25)' },
  send: { height: 54, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: C.ink },
});
