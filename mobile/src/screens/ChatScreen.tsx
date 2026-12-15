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
import RemoteLink, { RemoteMark } from './RemoteLink';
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
        <Pressable
          onPress={() => {
            if (st.remoteToday(id)) { st.show(`${f.name}とは今日もう遠隔リンクしました（1日1回まで）`); return; }
            fx.tap(); setCalling(true);
          }}
          accessibilityLabel="遠隔リンク"
          style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 12, borderRadius: 999,
            borderWidth: 1, borderColor: st.remoteToday(id) ? C.line : C.accent, opacity: st.remoteToday(id) ? 0.45 : pressed ? 0.7 : 1 }]}
        >
          <RemoteMark size={14} />
          <Text style={{ color: C.ink, fontWeight: '800', fontSize: 12 }}>遠隔リンク</Text>
        </Pressable>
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
