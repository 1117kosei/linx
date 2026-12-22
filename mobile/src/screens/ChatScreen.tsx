import React, { useState } from 'react';
import { LinkAvatar } from '../components/LinkAvatar';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../store';
import { C, card } from '../theme';
import { Avatar, Sub } from '../components/ui';
import { useNav } from '../nav';
import { PageHead } from './MemoriesScreen';
import { Button } from '../components/nativecn/Button';
import { Input } from '../components/nativecn/Input';
import { Text as UIText } from '../components/nativecn/Text';
import { Separator } from '../components/nativecn/Separator';
import RemoteLink from './RemoteLink';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { fx } from '../fx';

export function ChatListScreen() {
  const st = useStore();
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const ids = [...Object.keys(st.chats), ...st.friends.filter((f) => f.close).map((f) => f.id)]
    .filter((id, i, a) => a.indexOf(id) === i);
  return (
    <ScrollView contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 16, paddingBottom: 140, gap: 10 }}>
      <Text style={{ color: C.ink, fontSize: 22, fontWeight: '800', marginBottom: 6 }}>チャット</Text>
      {ids.map((id) => {
        const f = st.friend(id);
        if (!f) return null;
        const last = st.chats[id]?.slice(-1)[0];
        return (
          <Pressable key={id} onPress={() => nav.open({ kind: 'chat', id })} className="flex-row items-center gap-3 rounded-[22px] border border-border bg-card p-3 active:opacity-80">
            <LinkAvatar f={f} size={44} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: C.ink, fontWeight: '800' }}>{f.name}</Text>
              <Sub>{last ? last.text : 'メッセージを送ってみよう'}</Sub>
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function ChatRoomScreen({ id }: { id: string }) {
  const st = useStore();
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [calling, setCalling] = useState(false);
  const f = st.friend(id);
  if (!f) return null;
  const ms = st.chats[id] || [];
  const send = () => { if (!text.trim()) return; st.send(id, text.trim()); setText(''); };
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <PageHead title={f.name} right={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        {/* これまでの思い出（いっしょに撮った写真）を見返す */}
        <Pressable onPress={() => { fx.tap(); nav.open({ kind: 'memories', id }); }} accessibilityLabel={`${f.name}との思い出を見る`}
          style={({ pressed }) => ({ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface, borderWidth: 1, borderColor: C.line, opacity: pressed ? 0.7 : 1 })}>
          <Svg width={19} height={19} viewBox="0 0 24 24">
            <Rect x={3.5} y={4.5} width={17} height={15} rx={3} stroke={C.ink} strokeWidth={1.9} fill="none" />
            <Circle cx={9} cy={9.5} r={1.8} fill={C.ink} />
            <Path d="M4.5 17.5l5-5 3.5 3.5 2.5-2.5 4 4" stroke={C.ink} strokeWidth={1.9} fill="none" strokeLinejoin="round" />
          </Svg>
        </Pressable>
        <Pressable
          onPress={() => {
            const why = st.remoteBlock(id); if (why) { st.show(why); return; }
            fx.tap(); setCalling(true);
          }}
          accessibilityLabel="遠隔リンク（電話しながら2人で撮る）"
          style={({ pressed }) => ({ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center',
            backgroundColor: st.remoteBlock(id) ? C.surface : C.accent, opacity: pressed ? 0.7 : 1 })}
        >
          {!st.remoteBlock(id) && <View pointerEvents="none" style={{ position: 'absolute', width: 46, height: 46, borderRadius: 23, borderWidth: 2, borderColor: C.accent, borderStyle: 'dashed' }} />}
          <Svg width={18} height={18} viewBox="0 0 24 24">
            <Path fill={st.remoteBlock(id) ? C.muted : '#fff'} d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25c1.12.37 2.33.57 3.6.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z" />
          </Svg>
        </Pressable>
        </View>
      } />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 8 }} style={{ flex: 1 }}>
        {ms.map((m) => (
          <View key={m.id} style={{ alignSelf: m.from === 'me' ? 'flex-end' : 'flex-start', maxWidth: '78%',
            backgroundColor: m.from === 'me' ? C.accent : C.surface, borderRadius: 18, paddingVertical: 9, paddingHorizontal: 14 }}>
            <Text style={{ color: m.from === 'me' ? '#fff' : C.ink }}>{m.text}</Text>
          </View>
        ))}
      </ScrollView>
      <Separator />
      <View style={{ flexDirection: 'row', gap: 8, padding: 12, paddingBottom: insets.bottom + 12 }}>
        <Input value={text} onChangeText={setText} placeholder="メッセージ" onSubmitEditing={send} className="flex-1 rounded-full" />
        <Button onPress={send}><UIText>送信</UIText></Button>
      </View>
      {calling && <RemoteLink f={f} onClose={() => setCalling(false)} />}
    </KeyboardAvoidingView>
  );
}
