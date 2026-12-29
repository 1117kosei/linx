import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { photosWith, useStore } from '../store';
import { fx } from '../fx';
import { useNav } from '../nav';
import { daysUntil, Friend, LinkRecord, shortDate } from '../data';
import { PhotoView } from '../components/ui';

const DURATION = 6000;

/** ふたりで撮った写真（新しい4枚まで）で画面をうめる。1枚は全面、2枚は左右、3枚は左に1枚と右に2枚、4枚は2×2。なければその人の写真か色に、大きな誕生日 */
function Photos({ f, shots }: { f: Friend; shots: LinkRecord[] }) {
  if (!shots.length) {
    return (
      <View style={{ flex: 1, backgroundColor: f.color, justifyContent: 'flex-end' }}>
        {f.photo ? <Image source={{ uri: f.photo }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.25)' }]} />
        {f.month > 0 && <Text style={s.birth} numberOfLines={1} adjustsFontSizeToFit>{f.month}.{f.day}</Text>}
      </View>
    );
  }
  const cols = shots.length === 1 ? [[0]] : shots.length === 2 ? [[0], [1]] : shots.length === 3 ? [[0], [1, 2]] : [[0, 2], [1, 3]];
  return (
    <View style={{ flex: 1, flexDirection: 'row', gap: 6 }}>
      {cols.map((col, c) => (
        <View key={c} style={{ flex: 1, gap: 6 }}>
          {col.map((k) => (
            <View key={shots[k].id} style={{ flex: 1, overflow: 'hidden' }}>
              {/* 1枚の中の人と人の間は細く、写真と写真の間は太く */}
              <PhotoView photo={shots[k].photo!} style={{ backgroundColor: '#000' }} />
              <Text style={s.date}>{shortDate(shots[k].dayOffset)}</Text>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

/** ストーリーの枠: 写真、上の進み具合と名前、左右タップ。時間がたつと次へ進む */
function Frame({ keys, i, name, onGo, onClose, photo, children }: {
  keys: string[]; i: number; name: string; onGo: (d: number) => void; onClose: () => void; photo: React.ReactNode; children: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const prog = useRef(new Animated.Value(0)).current;
  const go = useRef(onGo);
  go.current = onGo;
  const page = useRef(i);
  useEffect(() => {
    if (page.current !== i) { page.current = i; prog.setValue(0); }
    const a = Animated.timing(prog, { toValue: 1, duration: DURATION, easing: Easing.linear, useNativeDriver: false });
    a.start(({ finished }) => { if (finished) go.current(1); });
    return () => a.stop();
  }, [i, prog]);
  const tap = (d: number) => { if (d < 0 && i === 0) prog.setValue(0); else { fx.tap(); onGo(d); } };
  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <StatusBar style="light" />
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        {/* 写真。左右タップで移動 */}
        <View style={{ flex: 1 }}>
          {photo}
          {/* 明るい写真でも、上の名前と✕が読めるように暗くする */}
          <Svg style={[s.shade, { height: insets.top + 110 }]} pointerEvents="none">
            <Defs><LinearGradient id="bday_top" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#000" stopOpacity="0.55" /><Stop offset="1" stopColor="#000" stopOpacity="0" /></LinearGradient></Defs>
            <Rect width="100%" height="100%" fill="url(#bday_top)" />
          </Svg>
          <View style={[StyleSheet.absoluteFill, { flexDirection: 'row' }]}>
            <Pressable style={{ flex: 1 }} onPress={() => tap(-1)} accessibilityLabel="前へ" />
            <Pressable style={{ flex: 2 }} onPress={() => tap(1)} accessibilityLabel="次へ" />
          </View>
        </View>

        {/* 上: 進み具合と名前 */}
        <View style={[s.top, { paddingTop: insets.top + 12 }]} pointerEvents="box-none">
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {keys.map((q, k) => (
              <View key={q} style={s.bar}>
                <Animated.View style={[s.fill, { width: k < i ? '100%' : k > i ? '0%' : prog.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
              </View>
            ))}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 8 }} pointerEvents="box-none">
            <Text style={s.name} numberOfLines={1}>{name}</Text>
            <Pressable onPress={onClose} hitSlop={14} accessibilityRole="button" accessibilityLabel="閉じる">
              <Svg width={24} height={24} viewBox="0 0 24 24"><Path d="M5 5l14 14M19 5L5 19" stroke="#fff" strokeWidth={2} strokeLinecap="round" /></Svg>
            </Pressable>
          </View>
        </View>

        <View style={{ paddingHorizontal: 20, paddingTop: 24, paddingBottom: insets.bottom + 20, gap: 18 }}>{children}</View>
      </View>
    </Modal>
  );
}

/** 誕生日の人のストーリー。左右タップで人を移動、下のボタンで寄せ書きを書くページへ */
export function BirthdayStory({ people, start, onClose }: { people: Friend[]; start: number | null; onClose: () => void }) {
  const st = useStore();
  const nav = useNav();
  const [i, setI] = useState(0);
  useEffect(() => { if (start !== null) setI(start); }, [start]);
  const p = people[i];
  if (start === null || !p) return null;
  const go = (d: number) => { if (i + d >= people.length) onClose(); else setI(Math.max(0, i + d)); };
  const n = daysUntil(p.month, p.day);
  const ws = st.wishes[p.id] || [];
  const sent = ws.some((w) => w.from === 'me');
  const note = [ws.length ? `${ws.length}人が書きました` : '', n === 0 ? (ws.length ? '' : 'まだだれも書いていません') : '寄せ書きは当日に届きます'].filter(Boolean).join('。');
  return (
    <Frame keys={people.map((q) => q.id)} i={i} name={p.name} onGo={go} onClose={onClose} photo={<Photos f={p} shots={photosWith(st, p.id).slice(0, 4)} />}>
      {/* 下: あと何日と、寄せ書き */}
      <View style={{ gap: 6 }}>
        <Text style={s.big}>{n === 0 ? '今日が誕生日' : `あと${n}日`}</Text>
        <Text style={{ color: '#d6d6d6', fontSize: 14 }}>{note}</Text>
      </View>
      {ws.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginHorizontal: -20 }} contentContainerStyle={{ gap: 20, paddingHorizontal: 20 }}>
          {ws.map((w) => (
            <View key={w.id} style={{ maxWidth: 200, gap: 2 }}>
              <Text style={{ color: '#a9a9a9', fontSize: 12 }}>{w.stamp} {w.from === 'me' ? 'あなた' : st.friend(w.from)?.name}</Text>
              <Text style={{ color: '#fff', fontSize: 14, fontWeight: '700' }} numberOfLines={2}>{w.text}</Text>
            </View>
          ))}
        </ScrollView>
      )}
      <Pressable style={s.send} accessibilityRole="button" onPress={() => { fx.tap(); onClose(); nav.open({ kind: 'wish', id: p.id }); }}>
        <Text style={{ color: '#111', fontWeight: '800', fontSize: 16 }}>{sent ? '書いた寄せ書きを見る' : '寄せ書きを書く'}</Text>
      </Pressable>
    </Frame>
  );
}

const s = StyleSheet.create({
  bar: { flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,.3)', overflow: 'hidden' },
  fill: { height: 3, backgroundColor: '#fff' },
  top: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: 12, gap: 18 },
  shade: { position: 'absolute', top: 0, left: 0, right: 0, width: '100%' },
  name: { flex: 1, color: '#fff', fontSize: 18, fontWeight: '800' },
  date: { position: 'absolute', left: 12, bottom: 10, color: '#fff', fontSize: 16, fontWeight: '800', textShadowColor: 'rgba(0,0,0,.6)', textShadowRadius: 6, textShadowOffset: { width: 0, height: 0 } },
  birth: { color: '#fff', fontSize: 128, lineHeight: 140, fontWeight: '900', letterSpacing: -6, paddingHorizontal: 20, paddingBottom: 8 },
  big: { color: '#fff', fontSize: 40, lineHeight: 50, fontWeight: '900' },
  send: { height: 54, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
});
