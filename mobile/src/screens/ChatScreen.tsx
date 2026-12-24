import React, { useRef, useState } from 'react';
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
import { CallBtn } from '../components/CallBtn';
import RemoteLink from './RemoteLink';
import { GroupAvatar, GroupRoomScreen } from './GroupScreens';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { fx } from '../fx';

export function ChatListScreen() {
  const st = useStore();
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const ids = [...Object.keys(st.chats), ...st.friends.filter((f) => f.close).map((f) => f.id)]
    .filter((id, i, a) => a.indexOf(id) === i);
  return (
    <ScrollView contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 16, paddingBottom: 190, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
        <Text style={{ color: C.ink, fontSize: 22, fontWeight: '800' }}>チャット</Text>
        <Button variant="outline" size="sm" onPress={() => { fx.tap(); if (st.live) st.show('グループは準備中です'); else nav.open({ kind: 'pickMembers' }); }}><UIText>＋ グループを作る</UIText></Button>
      </View>
      {st.groups.map((g) => {
        const last = st.chats[g.id]?.slice(-1)[0];
        const who = last && last.from !== 'system' && last.from !== 'me' ? `${st.friend(last.from)?.name ?? ''}: ` : '';
        return (
          <Pressable key={g.id} onPress={() => nav.open({ kind: 'chat', id: g.id })} className="flex-row items-center gap-3 rounded-[22px] border border-border bg-card p-3 active:opacity-80">
            <GroupAvatar g={g} size={48} />
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ color: C.ink, fontWeight: '800' }}>{g.name} <Text style={{ color: C.muted, fontWeight: '500' }}>{g.members.length + 1}</Text></Text>
              <Text numberOfLines={1} style={{ color: C.muted, fontSize: 12 }}>{last ? who + last.text : 'メッセージを送ってみよう'}</Text>
            </View>
          </Pressable>
        );
      })}
      {!ids.length && <Sub style={{ textAlign: 'center', marginTop: 30 }}>友達ができると、ここで話せます</Sub>}
      {ids.map((id) => {
        const f = st.friend(id);
        if (!f) return null;
        const last = st.chats[id]?.slice(-1)[0];
        return (
          <Pressable key={id} onPress={() => nav.open({ kind: 'chat', id })} className="flex-row items-center gap-3 rounded-[22px] border border-border bg-card p-3 active:opacity-80">
            <LinkAvatar f={f} size={44} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: C.ink, fontWeight: '800' }}>{f.name}</Text>
              <Text numberOfLines={1} style={{ color: C.muted, fontSize: 12 }}>{last ? last.text : 'メッセージを送ってみよう'}</Text>
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function ChatRoomScreen({ id }: { id: string }) {
  const g = useStore().group(id);
  return g ? <GroupRoomScreen g={g} /> : <FriendRoom id={id} />;
}

function FriendRoom({ id }: { id: string }) {
  const st = useStore();
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [calling, setCalling] = useState(false);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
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
        <CallBtn why={st.remoteBlock(id)} onPress={() => (st.live ? nav.openRemote(id) : setCalling(true))} label={st.live ? '遠隔リンク（離れたまま2人で撮る）' : '遠隔リンク（電話しながら2人で撮る）'} />
        </View>
      } />
      <ScrollView ref={scroll} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })} contentContainerStyle={{ padding: 16, gap: 8 }} style={{ flex: 1 }}>
        {ms.map((m) => (
          <View key={m.id} style={{ alignSelf: m.from === 'me' ? 'flex-end' : 'flex-start', maxWidth: '78%',
            backgroundColor: m.from === 'me' ? C.accent : C.surface, borderRadius: 18, paddingVertical: 9, paddingHorizontal: 14 }}>
            <Text style={{ color: m.from === 'me' ? '#fff' : C.ink }}>{m.text}</Text>
          </View>
        ))}
      </ScrollView>
      <Separator />
      <View style={{ flexDirection: 'row', gap: 8, padding: 12, paddingBottom: insets.bottom + 12 }}>
        <Input value={text} onChangeText={setText} placeholder="メッセージ" maxLength={1000} onSubmitEditing={send} className="flex-1 rounded-full" />
        <Button onPress={send}><UIText>送信</UIText></Button>
      </View>
      {calling && <RemoteLink fs={[f]} onClose={() => setCalling(false)} />}
    </KeyboardAvoidingView>
  );
}
