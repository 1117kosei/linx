import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../store';
import { C, card } from '../theme';
import { Avatar, Sub } from '../components/ui';
import { useNav } from '../nav';
import { PageHead } from './MemoriesScreen';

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
          <Pressable key={id} onPress={() => nav.open({ kind: 'chat', id })} style={[card, { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }]}>
            <Avatar f={f} size={44} />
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
  const f = st.friend(id);
  if (!f) return null;
  const ms = st.chats[id] || [];
  const send = () => { if (!text.trim()) return; st.send(id, text.trim()); setText(''); };
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <PageHead title={f.name} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 8 }} style={{ flex: 1 }}>
        {ms.map((m) => (
          <View key={m.id} style={{ alignSelf: m.from === 'me' ? 'flex-end' : 'flex-start', maxWidth: '78%',
            backgroundColor: m.from === 'me' ? C.accent : C.surface, borderRadius: 18, paddingVertical: 9, paddingHorizontal: 14 }}>
            <Text style={{ color: m.from === 'me' ? '#fff' : C.ink }}>{m.text}</Text>
          </View>
        ))}
      </ScrollView>
      <View style={{ flexDirection: 'row', gap: 8, padding: 12, paddingBottom: insets.bottom + 12, borderTopWidth: 1, borderColor: C.line }}>
        <TextInput value={text} onChangeText={setText} placeholder="メッセージ" placeholderTextColor={C.muted} onSubmitEditing={send}
          style={{ flex: 1, color: C.ink, backgroundColor: C.surface, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 10, fontSize: 16 }} />
        <Pressable onPress={send} style={{ backgroundColor: C.accent, borderRadius: 999, paddingHorizontal: 18, justifyContent: 'center' }}>
          <Text style={{ color: '#fff', fontWeight: '800' }}>送信</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}
