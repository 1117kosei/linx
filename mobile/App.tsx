import './global.css';
import { AddFriendScreen, NotifsScreen } from './src/screens/SocialScreens';
import { EditProfileScreen, FriendProfileScreen } from './src/screens/ProfilePages';
import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { DemoProvider, useStore } from './src/store';
import { LIVE } from './src/live/supabase';
import { LiveProvider } from './src/live/LiveProvider';
import LiveLinkFlow from './src/screens/LiveLinkFlow';
import { LiveAddFriendScreen, OpenedInvite } from './src/screens/LiveAddFriend';
import { C } from './src/theme';
import { fx } from './src/fx';
import { Toast } from './src/components/ui';
import { NavCtx, useNav, type Nav, type Page, type Tab } from './src/nav';
import RemoteLink from './src/screens/RemoteLink';
import TodayScreen from './src/screens/TodayScreen';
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
        <StatusBar style="dark" />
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
  const { toast, posts, shareId, setShareId } = useStore();
  const nav: Nav = {
    tab,
    setTab: (t) => { setPages([]); setTab(t); },
    open: (p) => setPages((ps) => [...ps, p]),
    back: () => setPages((ps) => ps.slice(0, -1)),
    openLink: (code) => { setLinkCode(code); setLinkOpen(true); },
  };
  const page = pages[pages.length - 1];
  return (
    <NavCtx.Provider value={nav}>
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        <View style={{ flex: 1 }}>
          {tab === 'today' && <TodayScreen covered={linkOpen || !!shareId} />}
          {tab === 'chat' && <ChatListScreen />}
          {tab === 'me' && <ProfileScreen />}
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
              {page.kind === 'remote' && <RemoteFromSky id={page.id} />}
            </View>
          )}
        </View>
        {!(page && (page.kind === 'chat' || page.kind === 'pickMembers' || page.kind === 'remote')) && <TabBar shoot={!page} />}
        {LIVE && <OpenedInvite />}
        {toast && <Toast text={toast} />}
      </View>
      <Modal visible={linkOpen} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setLinkOpen(false)}>
        {LIVE ? <LiveLinkFlow code={linkCode} onClose={() => setLinkOpen(false)} /> : <LinkFlow onClose={() => setLinkOpen(false)} />}
      </Modal>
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

/** 下のタブは文字だけの3つ。その上に、いつでも撮れる黒いボタン（shoot=タブの画面にいるとき） */
function TabBar({ shoot }: { shoot: boolean }) {
  const { tab, setTab, openLink } = useNav();
  const insets = useSafeAreaInsets();
  const item = (t: Tab) => {
    const on = tab === t;
    return (
      <Pressable key={t} onPress={() => { fx.tap(); setTab(t); }} style={s.tab} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={LABEL[t]}>
        <Text style={[s.tabText, on && { color: C.ink, fontWeight: '800' }]}>{LABEL[t]}</Text>
      </Pressable>
    );
  };
  return (
    <View style={[s.bar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      {shoot && (
        <Pressable onPress={() => { fx.tap(); openLink(); }} style={({ pressed }) => [s.shoot, pressed && { opacity: 0.8 }]} accessibilityRole="button">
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
