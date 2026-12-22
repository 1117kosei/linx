import './global.css';
import { AddFriendScreen, NotifsScreen } from './src/screens/SocialScreens';
import { EditProfileScreen, FriendProfileScreen } from './src/screens/ProfilePages';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { StoreProvider, useStore } from './src/store';
import { C } from './src/theme';
import { fx } from './src/fx';
import { Toast } from './src/components/ui';
import { NavCtx, useNav, type Nav, type Page, type Tab, PostButton } from './src/nav';
import RemoteLink from './src/screens/RemoteLink';
import TodayScreen from './src/screens/TodayScreen';
import CalendarScreen from './src/screens/CalendarScreen';
import MemoriesScreen from './src/screens/MemoriesScreen';
import { ChatListScreen, ChatRoomScreen } from './src/screens/ChatScreen';
import ProfileScreen, { FriendListScreen, MyAnnivsScreen } from './src/screens/ProfileScreen';
import LinkFlow from './src/screens/LinkFlow';
import { ShareStory } from './src/screens/ShareStory';
import AimToken from './src/components/AimToken';

export default function App() {
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <StatusBar style="light" />
        <Root />
      </StoreProvider>
    </SafeAreaProvider>
  );
}

function Root() {
  const [tab, setTab] = useState<Tab>('today');
  const [pages, setPages] = useState<Page[]>([]);
  const [linkOpen, setLinkOpen] = useState(false);
  const { toast, posts, shareId, setShareId } = useStore();
  const insets = useSafeAreaInsets();
  const nav: Nav = {
    tab,
    setTab: (t) => { setPages([]); setTab(t); },
    open: (p) => setPages((ps) => [...ps, p]),
    back: () => setPages((ps) => ps.slice(0, -1)),
    openLink: () => setLinkOpen(true),
  };
  const page = pages[pages.length - 1];
  return (
    <NavCtx.Provider value={nav}>
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        <View style={{ flex: 1 }}>
          {tab === 'today' && <TodayScreen />}
          {tab === 'cal' && <CalendarScreen asTab />}
          {tab === 'chat' && <ChatListScreen />}
          {tab === 'me' && <ProfileScreen />}
          {page && (
            <View style={StyleSheet.absoluteFill}>
              {page.kind === 'calendar' && <CalendarScreen />}
              {page.kind === 'memories' && <MemoriesScreen id={page.id} />}
              {page.kind === 'chat' && <ChatRoomScreen id={page.id} />}
              {page.kind === 'annivs' && <MyAnnivsScreen />}
              {page.kind === 'friends' && <FriendListScreen />}
              {page.kind === 'addFriend' && <AddFriendScreen />}
              {page.kind === 'notifs' && <NotifsScreen />}
              {page.kind === 'profile' && <FriendProfileScreen id={page.id} />}
              {page.kind === 'editProfile' && <EditProfileScreen />}
              {page.kind === 'remote' && <RemoteFromSky id={page.id} />}
            </View>
          )}
        </View>
        {!(page && (page.kind === 'chat' || page.kind === 'remote')) && <TabBar />}
        {tab === 'today' && !page && <AimToken bottom={Math.max(insets.bottom, 10) + 66 + 12} />}
        {toast && <Toast text={toast} />}
      </View>
      <Modal visible={linkOpen} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setLinkOpen(false)}>
        <LinkFlow onClose={() => setLinkOpen(false)} />
      </Modal>
      {shareId && <ShareStory post={posts.find((p) => p.id === shareId) ?? null} onClose={() => setShareId(null)} />}
    </NavCtx.Provider>
  );
}

const ICON: Record<Tab, (c: string) => React.ReactNode> = {
  today: (c) => (
    <>
      <Circle cx={12} cy={12} r={4.2} stroke={c} strokeWidth={1.8} fill="none" />
      <Path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" stroke={c} strokeWidth={1.8} strokeLinecap="round" />
    </>
  ),
  cal: (c) => (
    <>
      <Rect x={3.5} y={5} width={17} height={15.5} rx={3} stroke={c} strokeWidth={1.8} fill="none" />
      <Path d="M3.5 10h17M8 3v4M16 3v4" stroke={c} strokeWidth={1.8} strokeLinecap="round" />
    </>
  ),
  chat: (c) => (
    <>
      <Path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4 3.5V17h0a2 2 0 0 1-2-2z" stroke={c} strokeWidth={1.8} strokeLinejoin="round" fill="none" />
      <Path d="M8.5 9h7M8.5 12.5h4.5" stroke={c} strokeWidth={1.8} strokeLinecap="round" />
    </>
  ),
  me: (c) => (
    <>
      <Circle cx={12} cy={8.5} r={4} stroke={c} strokeWidth={1.8} fill="none" />
      <Path d="M4 20c.8-4 4-6 8-6s7.2 2 8 6" stroke={c} strokeWidth={1.8} strokeLinecap="round" fill="none" />
    </>
  ),
};
const LABEL: Record<Tab, string> = { today: 'きょう', cal: 'カレンダー', chat: 'チャット', me: 'プロフィール' };



/** Skyの星を長押しして始めた遠隔リンク（下タブの上に全画面で出す） */
function RemoteFromSky({ id }: { id: string }) {
  const st = useStore();
  const nav = useNav();
  const f = st.friend(id);
  return f ? <RemoteLink f={f} onClose={nav.back} /> : null;
}

function TabBar() {
  const { tab, setTab, openLink } = useNav();
  const insets = useSafeAreaInsets();
  // 選んでいるタブの印は輪。別のタブを押すと、輪がコロコロ転がってそこへ移動する
  const xs = useRef<Partial<Record<Tab, number>>>({});
  const x = useRef(new Animated.Value(-100)).current;
  const placed = useRef(false);
  const go = (t: Tab, now = false) => {
    const to = xs.current[t];
    if (to == null) return;
    if (now || !placed.current) { x.setValue(to); placed.current = true; return; }
    Animated.spring(x, { toValue: to, useNativeDriver: true, speed: 9, bounciness: 7 }).start();
  };
  useEffect(() => { go(tab); }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps
  const R = 30;
  const item = (t: Tab) => {
    const on = tab === t;
    const col = on ? C.ink : C.muted;
    return (
      <Pressable key={t} onPress={() => { fx.tap(); setTab(t); }} style={s.tab}
        onLayout={(e) => { xs.current[t] = e.nativeEvent.layout.x + 32 - R / 2; if (t === tab) go(t, true); }} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={LABEL[t]}>
        <Svg width={22} height={22} viewBox="0 0 24 24">{ICON[t](col)}</Svg>
        <Text style={[s.tabText, { color: col, fontWeight: on ? '800' : '500' }]}>{LABEL[t]}</Text>
      </Pressable>
    );
  };
  return (
    <View style={[s.barWrap, { paddingBottom: Math.max(insets.bottom, 10) }]} pointerEvents="box-none">
      <View style={s.bar}>
        <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 10.5, width: R, height: R, borderRadius: R / 2,
          borderWidth: 2.5, borderColor: C.accent, borderStyle: 'dashed',
          transform: [{ translateX: x }, { rotate: x.interpolate({ inputRange: [0, 1000], outputRange: ['0deg', `${(1000 / (Math.PI * R)) * 360}deg`] }) }] }} />
        {item('today')}
        {item('cal')}
        <PostButton onPress={openLink} />
        {item('chat')}
        {item('me')}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  barWrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 12 },
  bar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around',
    backgroundColor: 'rgba(22,22,28,0.94)', borderColor: C.line, borderWidth: 1, borderRadius: 28, height: 66,
  },
  tab: { alignItems: 'center', justifyContent: 'center', gap: 3, width: 64, height: 60 },
  tabText: { fontSize: 10 },
});
