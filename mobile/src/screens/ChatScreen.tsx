import React, { useRef, useState } from 'react';
import { ChatCard } from '../components/ChatCard';
import { PokeBtn } from '../components/PokeBtn';
import { PushAsk } from '../components/PushAsk';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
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
import { useDraft } from '../draft';
import { useLooking } from '../live/looking';

const NUM_GROUP = 58; // グループのアイコンの大きさ（誕生日の数字と同じ高さ）

/** チャット一覧。友達ごとのカードが重なって並ぶ */
export function ChatListScreen() {
  const st = useStore();
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const ids = [...Object.keys(st.chats), ...st.friends.filter((f) => f.close).map((f) => f.id)]
    .filter((id, i, a) => a.indexOf(id) === i);
  const width = useWindowDimensions().width - 24;
  const fs = ids.flatMap((id) => st.friend(id) ?? []);
  // 自分が今日撮るまでは、つついている人のカードに出しておく
  const poking = (id: string) => !st.postedToday && st.pokes.some((k) => k.today && k.from === id);
  return (
    <ScrollView contentContainerStyle={{ paddingTop: insets.top + 6, paddingBottom: 190 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, height: 60 }}>
        <Text style={{ color: C.ink, fontSize: 26, fontWeight: '800' }}>チャット</Text>
        <Pressable onPress={() => { fx.tap(); if (st.live) st.show('グループは準備中です'); else nav.open({ kind: 'pickMembers' }); }} hitSlop={12}
          style={({ pressed }) => pressed && { opacity: 0.6 }} accessibilityRole="button">
          <Text style={{ color: C.ink, fontSize: 15, fontWeight: '800' }}>グループを作る</Text>
        </Pressable>
      </View>
      {!fs.length && !st.groups.length && <Sub style={{ textAlign: 'center', marginTop: 30 }}>友達ができると、ここで話せます</Sub>}
      <PushAsk />
      <View style={{ paddingHorizontal: 12, paddingTop: 6 }}>
        {st.groups.map((g, i) => {
          const last = st.chats[g.id]?.slice(-1)[0];
          const who = last && last.from !== 'system' && last.from !== 'me' ? `${st.friend(last.from)?.name ?? ''}: ` : '';
          return <ChatCard key={g.id} width={width} id={g.id} name={g.name} count={g.members.length + 1} text={last ? who + last.text : 'メッセージを送ってみよう'} first={i === 0}
            right={<GroupAvatar g={g} size={NUM_GROUP} />} onPress={() => nav.open({ kind: 'chat', id: g.id })} />;
        })}
        {fs.map((f, i) => (
          <ChatCard key={f.id} width={width} f={f} id={f.id} name={f.name} text={poking(f.id) ? 'あなたをつついてます' : st.chats[f.id]?.slice(-1)[0]?.text ?? 'メッセージを送ってみよう'} first={!st.groups.length && i === 0}
            onPress={() => nav.open({ kind: 'chat', id: f.id })} />
        ))}
      </View>
    </ScrollView>
  );
}

export function ChatRoomScreen({ id }: { id: string }) {
  useLooking(id);
  const g = useStore().group(id);
  return g ? <GroupRoomScreen g={g} /> : <FriendRoom id={id} />;
}

function FriendRoom({ id }: { id: string }) {
  const st = useStore();
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const [text, setText] = useDraft(id);
  const [calling, setCalling] = useState(false);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const f = st.friend(id);
  if (!f) return null;
  const ms = st.chats[id] || [];
  const send = () => { if (!text.trim()) return; fx.sent(); st.send(id, text.trim()); setText(''); };
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <PageHead title={f.name} room={172} label={`${f.name}のプロフィールを見る`} onTitle={() => { fx.tap(); nav.open({ kind: 'profile', id }); }} right={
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
        <PokeBtn f={f} />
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
