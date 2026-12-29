import React, { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { useStore } from '../store';
import { useNav } from '../nav';
import { C } from '../theme';
import { fx } from '../fx';
import { useDraft } from '../draft';
import { Friend, Group, GROUP_MAX } from '../data';
import { Avatar, Sub } from '../components/ui';
import { CallBtn } from '../components/CallBtn';
import { ICON } from '../components/IconBtn';
import { PickRow } from '../components/PickRow';
import { Button } from '../components/nativecn/Button';
import { Input } from '../components/nativecn/Input';
import { Separator } from '../components/nativecn/Separator';
import { Sheet, SheetTitle } from '../components/nativecn/Sheet';
import { Text as UIText } from '../components/nativecn/Text';
import { PageHead } from './MemoriesScreen';
import RemoteLink from './RemoteLink';

const useMembers = (g: Group) => {
  const st = useStore();
  return g.members.map(st.friend).filter((f): f is Friend => !!f);
};

/** グループのアイコン: 2人のアイコンをななめに重ねる */
export function GroupAvatar({ g, size = 44 }: { g: Group; size?: number }) {
  const [a, b] = useMembers(g);
  const d = size * 0.66;
  return (
    <View style={{ width: size, height: size }}>
      {a && <View style={{ position: 'absolute', left: 0, top: 0 }}><Avatar f={a} size={d} /></View>}
      {b && <View style={{ position: 'absolute', right: -2, bottom: -2, borderRadius: size, borderWidth: 2, borderColor: C.bg }}><Avatar f={b} size={d} /></View>}
    </View>
  );
}

/** 友達をえらんでグループを作る（addTo があるときは、そのグループに人を足す） */
export function PickMembersScreen({ addTo }: { addTo?: string }) {
  const st = useStore();
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const [picked, setPicked] = useState<string[]>([]);
  const [name, setName] = useState('');
  const g = addTo ? st.group(addTo) : undefined;
  const room = GROUP_MAX - 1 - (g?.members.length ?? 0);
  const min = g ? 1 : 2;
  const toggle = (id: string) => {
    if (picked.includes(id)) { setPicked(picked.filter((x) => x !== id)); return; }
    if (picked.length >= room) { st.show(`グループは自分も入れて${GROUP_MAX}人まで`); return; }
    setPicked([...picked, id]);
  };
  const [busy, setBusy] = useState(false);
  const done = async () => {
    fx.pop();
    if (g) { nav.back(); st.addMembers(g.id, picked); return; }
    setBusy(true);
    const made = await st.addGroup(name.trim(), picked);
    setBusy(false);
    if (!made) return; // 理由は addGroup が出す
    nav.back();
    nav.open({ kind: 'chat', id: made.id });
  };
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <PageHead title={g ? `${g.name}に追加` : 'グループを作る'} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 8 }} keyboardShouldPersistTaps="handled">
        {!g && <Input value={name} onChangeText={setName} placeholder="グループの名前（なくてもOK）" maxLength={20} />}
        <Sub style={{ marginTop: 6, marginBottom: 2 }}>{picked.length}人えらび中 ・ 自分も入れて{GROUP_MAX}人まで</Sub>
        {st.friends.filter((f) => !g?.members.includes(f.id)).map((f) => (
          <PickRow key={f.id} f={f} on={picked.includes(f.id)} onPress={() => toggle(f.id)} />
        ))}
      </ScrollView>
      <Separator />
      <View style={{ padding: 12, paddingBottom: insets.bottom + 12 }}>
        <Button size="lg" disabled={picked.length < min || busy} onPress={done}>
          <UIText>{picked.length < min ? `友達を${min}人以上えらんでください` : g ? `${picked.length}人を追加する` : `${picked.length + 1}人のグループを作る`}</UIText>
        </Button>
      </View>
    </KeyboardAvoidingView>
  );
}

/** グループのチャット。右上はメンバーと、グループ遠隔リンク（電話） */
export function GroupRoomScreen({ g }: { g: Group }) {
  const st = useStore();
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const members = useMembers(g);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [text, setText] = useDraft(g.id);
  const [calling, setCalling] = useState(false);
  const [info, setInfo] = useState(false);
  const ms = st.chats[g.id] || [];
  const send = () => { if (!text.trim()) return; fx.sent(); st.send(g.id, text.trim()); setText(''); };
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <PageHead title={`${g.name}（${members.length + 1}）`} room={124} right={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Pressable onPress={() => { fx.tap(); setInfo(true); }} accessibilityLabel="グループのメンバー"
            style={({ pressed }) => ({ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface, borderWidth: 1, borderColor: C.line, opacity: pressed ? 0.7 : 1 })}>
            <Svg width={20} height={20} viewBox="0 0 24 24">
              <Circle cx={9} cy={8.5} r={3.2} {...ICON} />
              <Path d="M3 19c.6-3.2 3-4.8 6-4.8s5.4 1.6 6 4.8M15.5 5.6a3.2 3.2 0 0 1 0 5.8M17.5 14.6c1.9.7 3.1 2.2 3.5 4.4" {...ICON} />
            </Svg>
          </Pressable>
          <CallBtn why={st.groupRemoteBlock(g.id)} onPress={() => (st.live ? nav.openRemote(g.id, undefined, true) : setCalling(true))} label={st.live ? 'グループ遠隔リンク（離れたままみんなで撮る）' : 'グループ遠隔リンク（電話しながらみんなで撮る）'} />
        </View>
      } />
      <ScrollView ref={scroll} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })} contentContainerStyle={{ padding: 16, gap: 8 }} style={{ flex: 1 }}>
        {ms.map((m, i) => {
          if (m.from === 'system') return <Sub key={m.id} style={{ textAlign: 'center', marginVertical: 4 }}>{m.text}</Sub>;
          const mine = m.from === 'me';
          const f = mine ? undefined : st.friend(m.from);
          const head = !mine && ms[i - 1]?.from !== m.from; // 続けて話しているときは、名前とアイコンは最初だけ
          const open = () => { if (f) { fx.tap(); nav.open({ kind: 'profile', id: f.id }); } };
          return (
            <View key={m.id} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '82%', flexDirection: 'row', gap: 8 }}>
              {!mine && <View style={{ width: 32 }}>{head && f && <Pressable onPress={open} hitSlop={6} accessibilityRole="button" accessibilityLabel={`${f.name}のプロフィールを見る`}><Avatar f={f} size={32} /></Pressable>}</View>}
              <View style={{ flexShrink: 1, gap: 3, alignItems: mine ? 'flex-end' : 'flex-start' }}>
                {head && <Pressable onPress={open} disabled={!f} hitSlop={6}><Sub>{f?.name}</Sub></Pressable>}
                <View style={{ backgroundColor: mine ? C.accent : C.surface, borderRadius: 18, paddingVertical: 9, paddingHorizontal: 14 }}>
                  <Text style={{ color: mine ? '#fff' : C.ink }}>{m.text}</Text>
                </View>
              </View>
            </View>
          );
        })}
      </ScrollView>
      <Separator />
      <View style={{ flexDirection: 'row', gap: 8, padding: 12, paddingBottom: insets.bottom + 12 }}>
        <Input value={text} onChangeText={setText} placeholder="メッセージ" maxLength={1000} onSubmitEditing={send} className="flex-1 rounded-full" />
        <Button onPress={send}><UIText>送信</UIText></Button>
      </View>
      {info && <GroupInfo g={g} members={members} onClose={() => setInfo(false)} onLeft={() => { nav.back(); st.leaveGroup(g.id); st.show(`${g.name}から抜けました`); }} />}
      {calling && <RemoteLink fs={members} group={g} onClose={() => setCalling(false)} />}
    </KeyboardAvoidingView>
  );
}

/** メンバーの一覧・名前を変える・人を足す・抜ける */
function GroupInfo({ g, members, onClose, onLeft }: { g: Group; members: Friend[]; onClose: () => void; onLeft: () => void }) {
  const st = useStore();
  const nav = useNav();
  const [name, setName] = useState(g.name);
  const [sure, setSure] = useState(false);
  const changed = !!name.trim() && name.trim() !== g.name;
  return (
    <Sheet open onClose={onClose}>
      <SheetTitle>メンバー {members.length + 1}人</SheetTitle>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Input value={name} onChangeText={setName} maxLength={20} accessibilityLabel="グループの名前" className="flex-1" />
        <Button variant="outline" disabled={!changed} style={{ opacity: changed ? 1 : 0.4 }} onPress={() => { fx.tap(); st.renameGroup(g.id, name.trim()); onClose(); }}><UIText>名前を変える</UIText></Button>
      </View>
      <ScrollView style={{ maxHeight: 280 }} contentContainerStyle={{ gap: 4 }}>
        {[st.me, ...members].map((f) => (
          <Pressable key={f.id} disabled={f.id === 'me'} onPress={() => { onClose(); nav.open({ kind: 'profile', id: f.id }); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 }}>
            <Avatar f={f} size={36} />
            <Text style={{ flex: 1, color: C.ink, fontWeight: '700' }}>{f.name}</Text>
            {f.id !== 'me' && <Text style={{ color: C.muted, fontSize: 18 }}>›</Text>}
          </Pressable>
        ))}
      </ScrollView>
      {members.length + 1 < GROUP_MAX && (
        <Button variant="outline" onPress={() => { fx.tap(); onClose(); nav.open({ kind: 'pickMembers', addTo: g.id }); }}><UIText>＋ 友達を追加</UIText></Button>
      )}
      <Button variant="ghost" onPress={() => { fx.tap(); if (sure) { onClose(); onLeft(); } else setSure(true); }}>
        <UIText style={{ color: '#e5484d' }}>{sure ? 'もう一度押すとグループを抜けます' : 'グループを抜ける'}</UIText>
      </Button>
    </Sheet>
  );
}
