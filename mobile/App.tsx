import './global.css';
import { AddFriendScreen, NotifsScreen } from './src/screens/SocialScreens';
import { EditProfileScreen, FriendProfileScreen } from './src/screens/ProfilePages';
import React, { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { DemoProvider, isMyDay, useStore } from './src/store';
import { LIVE } from './src/live/supabase';
import { LiveProvider } from './src/live/LiveProvider';
import { onNearTap } from './src/live/near';
import { onPushTap } from './src/live/push';
import { NearScreen } from './src/screens/NearScreen';
import LiveLinkFlow from './src/screens/LiveLinkFlow';
import { IncomingCall } from './src/screens/LiveCall';
import { LiveAddFriendScreen, OpenedInvite } from './src/screens/LiveAddFriend';
import { C } from './src/theme';
import { NEON } from './src/look';
import { BIRTHDAY, pale, seasonOf } from './src/seasons';
import { today } from './src/data';
import { fx } from './src/fx';
import { PushIntro } from './src/components/PushIntro';
import { FrontHost } from './src/components/Front';
import { Toast } from './src/components/ui';
import { NavCtx, useNav, type Nav, type Page, type Tab } from './src/nav';
import RemoteLink from './src/screens/RemoteLink';
import TodayScreen from './src/screens/TodayScreen';
import WishScreen from './src/screens/WishScreen';
import AlbumScreen from './src/screens/AlbumScreen';
import CalendarScreen from './src/screens/CalendarScreen';
import MemoriesScreen from './src/screens/MemoriesScreen';
import { ChatListScreen, ChatRoomScreen } from './src/screens/ChatScreen';
import { PickMembersScreen } from './src/screens/GroupScreens';
import ProfileScreen, { FriendListScreen, MyAnnivsScreen } from './src/screens/ProfileScreen';
import LinkFlow from './src/screens/LinkFlow';
import { ShareStory } from './src/screens/ShareStory';

/** サーバーの場所が書いてあれば本物のデータ、なければ見本データ（src/config.ts） */
const StoreProvider = LIVE ? LiveProvider : DemoProvider;

export default function App() {
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <Root />
      </StoreProvider>
    </SafeAreaProvider>
  );
}

function Root() {
  const [tab, setTab] = useState<Tab>('today');
  const [pages, setPages] = useState<Page[]>([]);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkCode, setLinkCode] = useState<string>();
  const [far, setFar] = useState<{ id: string; call?: string; group?: boolean }>();
  const [opened, setOpened] = useState(0); // 閉じる動きの途中で開き直しても、最初から始める
  const { toast, posts, shareId, setShareId } = useStore();
  const nav: Nav = {
    tab,
    setTab: (t) => { setPages([]); setTab(t); },
    open: (p) => setPages((ps) => [...ps, p]),
    back: () => setPages((ps) => ps.slice(0, -1)),
    openLink: (code) => { setFar(undefined); setLinkCode(code); setOpened((n) => n + 1); setLinkOpen(true); },
    openRemote: (id, call, group) => { setFar({ id, call, group }); setOpened((n) => n + 1); setLinkOpen(true); },
  };
  // メッセージ・「つつかれてます」・「近くにいるかも」の通知を押したら、そのチャットを開く（撮っている途中なら何もしない）
  const busy = useRef(false);
  busy.current = linkOpen || !!shareId;
  useEffect(() => {
    const go = (id: string) => { if (!busy.current) { setTab('chat'); setPages([{ kind: 'chat', id }]); } };
    const offs = [onNearTap(go), onPushTap(go)];
    return () => offs.forEach((off) => off());
  }, []);
  const page = pages[pages.length - 1];
  // 「今日」の裏（ネオンの秘密基地）が見えている間は、下のボタンとタブもネオンにする
  const [neon, setNeon] = useState(false);
  const dark = neon && tab === 'today' && !page;
  return (
    <NavCtx.Provider value={nav}>
      <StatusBar style={dark && !linkOpen && !shareId ? 'light' : 'dark'} />
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        <View style={{ flex: 1 }}>
          {tab === 'today' && <TodayScreen covered={linkOpen || !!shareId} onNeon={setNeon} />}
          {tab === 'chat' && <ChatListScreen />}
          {tab === 'me' && <ProfileScreen covered={!!page || linkOpen || !!shareId} />}
          {page && (
            <View style={StyleSheet.absoluteFill}>
              {page.kind === 'calendar' && <CalendarScreen />}
              {page.kind === 'memories' && <MemoriesScreen id={page.id} />}
              {page.kind === 'chat' && <ChatRoomScreen id={page.id} />}
              {page.kind === 'pickMembers' && <PickMembersScreen addTo={page.addTo} />}
              {page.kind === 'annivs' && <MyAnnivsScreen />}
              {page.kind === 'friends' && <FriendListScreen />}
              {page.kind === 'addFriend' && (LIVE ? <LiveAddFriendScreen /> : <AddFriendScreen />)}
              {page.kind === 'notifs' && <NotifsScreen />}
              {page.kind === 'profile' && <FriendProfileScreen id={page.id} />}
              {page.kind === 'editProfile' && <EditProfileScreen />}
              {page.kind === 'wish' && <WishScreen id={page.id} />}
              {page.kind === 'album' && <AlbumScreen />}
              {page.kind === 'near' && <NearScreen />}
              {page.kind === 'remote' && <RemoteFromSky id={page.id} />}
            </View>
          )}
        </View>
        {!(page && (page.kind === 'chat' || page.kind === 'pickMembers' || page.kind === 'remote' || page.kind === 'wish' || page.kind === 'album')) && <TabBar shoot={!page} neon={dark} />}
        {LIVE && !linkOpen && !shareId && <PushIntro />}
        {LIVE && <OpenedInvite />}
        {LIVE && !linkOpen && !shareId && <IncomingCall />}
        {toast && <Toast text={toast} neon={dark} />}
      </View>
      <Modal visible={linkOpen} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setLinkOpen(false)}>
        {LIVE ? <LiveLinkFlow key={opened} code={linkCode} far={far} onClose={() => setLinkOpen(false)} /> : <LinkFlow onClose={() => setLinkOpen(false)} />}
      </Modal>
      <FrontHost />
      {shareId && <ShareStory post={posts.find((p) => p.id === shareId) ?? null} onClose={() => setShareId(null)} />}
    </NavCtx.Provider>
  );
}

const LABEL: Record<Tab, string> = { today: '今日', chat: 'チャット', me: 'プロフィール' };

/** Skyの星を長押しして始めた遠隔リンク（下タブの上に全画面で出す） */
function RemoteFromSky({ id }: { id: string }) {
  const st = useStore();
  const nav = useNav();
  const f = st.friend(id);
  return f ? <RemoteLink fs={[f]} onClose={nav.back} /> : null;
}

/** 下のタブは文字だけの3つ。その上に、いつでも撮れる黒いボタン（shoot=タブの画面にいるとき、neon=「今日」の裏が見えているとき） */
function TabBar({ shoot, neon }: { shoot: boolean; neon: boolean }) {
  const { tab, setTab, openLink } = useNav();
  const insets = useSafeAreaInsets();
  const { wall, button } = isMyDay(useStore()) ? BIRTHDAY : seasonOf(today());
  const item = (t: Tab) => {
    const on = tab === t;
    return (
      <Pressable key={t} onPress={() => { fx.tap(); setTab(t); }} style={s.tab} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={LABEL[t]}>
        <Text style={[s.tabText, neon && { color: NEON.muted }, on && { color: neon ? NEON.ink : C.ink, fontWeight: '800' }]}>{LABEL[t]}</Text>
      </Pressable>
    );
  };
  return (
    <View style={[s.bar, neon && { backgroundColor: wall }, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      {shoot && (
        <Pressable onPress={() => { fx.tap(); openLink(); }} style={({ pressed }) => [s.shoot, neon && { backgroundColor: `${button}22`, borderWidth: 2.5, borderColor: pale(button, 0.8), boxShadow: `0 0 8px 1px ${button}, 0 0 28px 3px ${button}99, inset 0 0 18px ${button}88` }, pressed && { opacity: 0.8 }]} accessibilityRole="button">
          <Text style={{ color: C.bg, fontSize: 16, fontWeight: '800' }}>今日会った人とリンクして撮る</Text>
        </Pressable>
      )}
      <View style={s.tabs}>
        {item('today')}
        {item('chat')}
        {item('me')}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: C.bg },
  shoot: { height: 52, marginTop: 10, marginHorizontal: 20, borderRadius: 14, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  tabs: { flexDirection: 'row', alignItems: 'center', height: 52, paddingHorizontal: 8 },
  tab: { flex: 1, height: 52, alignItems: 'center', justifyContent: 'center' },
  tabText: { color: C.muted, fontSize: 13, fontWeight: '500' },
});
