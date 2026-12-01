import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../store';
import { C } from '../theme';
import { longDate, shortDate } from '../data';
import { Avatar, PhotoView, Sub } from '../components/ui';
import { useNav } from '../nav';

export function PageHead({ title }: { title: string }) {
  const nav = useNav();
  return (
    <View style={s.head}>
      <Pressable onPress={nav.back} hitSlop={12} style={s.back} accessibilityLabel="戻る"><Text style={{ color: C.ink, fontSize: 22 }}>‹</Text></Pressable>
      <Text style={{ color: C.ink, fontWeight: '800', fontSize: 16 }}>{title}</Text>
      <View style={{ width: 38 }} />
    </View>
  );
}

/** その人との思い出（リンクした日の写真を日付順に） */
export default function MemoriesScreen({ id }: { id: string }) {
  const st = useStore();
  const insets = useSafeAreaInsets();
  const f = st.friend(id);
  if (!f) return null;
  const h = st.history(id);
  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
      <PageHead title={`${f.name}との思い出`} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 140, gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Avatar f={f} size={48} />
          <View>
            <Text style={{ color: C.ink, fontWeight: '800', fontSize: 16 }}>{f.name}</Text>
            <Sub>{h.length}回リンク{h.length ? ` ・ はじめて ${longDate(h[h.length - 1].dayOffset)}` : ''}</Sub>
          </View>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {h.map((x) => (
            <View key={x.id} style={{ width: '48%', gap: 4 }}>
              <View style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: 12, overflow: 'hidden' }}>
                {x.photo && <PhotoView photo={x.photo} />}
              </View>
              <Text style={{ color: C.muted, fontSize: 12 }}>
                <Text style={{ color: C.accent, fontWeight: '800' }}>{shortDate(x.dayOffset)}</Text>{x.title ? ` ${x.title}` : ''}
              </Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, height: 52 },
  back: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
});
