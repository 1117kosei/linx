import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../store';
import { C, card } from '../theme';
import { ME } from '../data';
import { Sub } from '../components/ui';
import { Card } from '../components/nativecn/Card';

export default function ProfileScreen() {
  const st = useStore();
  const insets = useSafeAreaInsets();
  const mine = st.annivs.filter((a) => a.who === 'me');
  const linked = new Set(st.links.map((l) => l.with)).size;
  const myPosts = st.posts.filter((p) => p.from === 'me').length;
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 140, gap: 14 }}>
      <View style={{ height: 300 + insets.top, backgroundColor: C.navy, justifyContent: 'flex-end', padding: 20 }}>
        <View style={{ position: 'absolute', top: insets.top + 40, alignSelf: 'center', width: 150, height: 150, borderRadius: 75, backgroundColor: C.accent, opacity: 0.35 }} />
        <Text style={{ position: 'absolute', top: insets.top + 70, alignSelf: 'center', color: '#fff', fontSize: 80, fontWeight: '900' }}>{ME.name.slice(0, 1)}</Text>
        <Text style={{ color: '#fff', fontSize: 28, fontWeight: '900' }}>{ME.name}</Text>
        <Text style={{ color: '#dfe3ff', marginTop: 2 }}>@{ME.handle} ・ 🎂 {ME.month}月{ME.day}日</Text>
      </View>
      <View style={{ paddingHorizontal: 16, gap: 14 }}>
        <Sub style={{ fontSize: 13 }}>{st.friends.length} 友達 ・ {linked}人とリンク ・ 投稿 {myPosts}</Sub>
        <Text style={{ color: C.ink, fontSize: 18, fontWeight: '800' }}>あなたの記念日</Text>
        {mine.map((a) => (
          <Card key={a.id} className="flex-row items-center gap-3 p-3.5">
            <Text style={{ fontSize: 26 }}>{a.emoji}</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ color: C.ink, fontWeight: '800' }}>{a.title}</Text>
              <Sub>{a.month}月{a.day}日</Sub>
            </View>
          </Card>
        ))}
        <Sub>記念日はカレンダー（Skyの右上）から追加できます</Sub>
      </View>
    </ScrollView>
  );
}
