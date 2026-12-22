import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useStore } from '../store';
import { C } from '../theme';
import { fx } from '../fx';
import { daysUntil, Friend } from '../data';
import { Avatar } from '../components/ui';
import { Button } from '../components/nativecn/Button';
import { Input } from '../components/nativecn/Input';
import { Text as UIText } from '../components/nativecn/Text';

const STAMPS = ['🎉', '🎂', '💐', '🎁', '✨'];
const DURATION = 6000;

/** 誕生日の人のストーリー。左右タップで人を移動、下から寄せ書きを送る */
export function BirthdayStory({ people, start, onClose }: { people: Friend[]; start: number | null; onClose: () => void }) {
  const st = useStore();
  const insets = useSafeAreaInsets();
  const [i, setI] = useState(0);
  const [text, setText] = useState('');
  const [stamp, setStamp] = useState(STAMPS[0]);
  const [typing, setTyping] = useState(false);
  const prog = useRef(new Animated.Value(0)).current;
  const open = start !== null;

  useEffect(() => { if (start !== null) { setI(start); prog.setValue(0); } }, [start, prog]);

  const go = (d: number) => {
    const n = i + d;
    if (n < 0) { prog.setValue(0); return; }
    if (n >= people.length) { onClose(); return; }
    fx.tap();
    prog.setValue(0);
    setText('');
    setI(n);
  };

  // 自動で次の人へ。書いている間は止める
  useEffect(() => {
    if (!open || typing) return;
    let left = 0;
    prog.stopAnimation((v) => { left = 1 - v; });
    const a = Animated.timing(prog, { toValue: 1, duration: DURATION * Math.max(left, 0.05), easing: Easing.linear, useNativeDriver: false });
    a.start(({ finished }) => { if (finished) go(1); });
    return () => a.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, i, typing]);

  if (!open) return null;
  const p = people[i];
  if (!p) return null;
  const n = daysUntil(p.month, p.day);
  const ws = st.wishes[p.id] || [];
  const done = ws.some((w) => w.from === 'me');

  const send = () => {
    const t = text.trim() || 'おめでとう！';
    st.addWish(p.id, stamp, t);
    fx.pop();
    st.show(n === 0 ? `${p.name}さんに寄せ書きを送りました（${p.name}さんのページで見られます）` : `${p.name}さんの誕生日に届くよう予約しました（${p.name}さんのページで見られます）`);
    setText('');
    setTyping(false);
  };

  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <StatusBar style="light" />
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: '#000' }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[StyleSheet.absoluteFill, { backgroundColor: p.color, opacity: 0.28 }]} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: n === 0 ? '#2a1f05' : '#0b0d1f', opacity: 0.6 }]} />

        {/* 上: 進み具合と名前 */}
        <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 12, gap: 10 }}>
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {people.map((q, k) => (
              <View key={q.id} style={s.bar}>
                <Animated.View style={[s.fill, { width: k < i ? '100%' : k > i ? '0%' : prog.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
              </View>
            ))}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Avatar f={p} size={32} />
            <Text style={{ color: '#fff', fontWeight: '800', flex: 1 }}>{p.name}</Text>
            <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="閉じる"><Text style={{ color: '#fff', fontSize: 22 }}>✕</Text></Pressable>
          </View>
        </View>

        {/* 真ん中: 左右タップで移動 */}
        <View style={{ flex: 1 }}>
          <View style={s.center} pointerEvents="none">
            {n === 0 && <Text style={{ fontSize: 34 }}>👑</Text>}
            <Avatar f={p} size={140} ring={n === 0 ? C.gold : C.blue} />
            <Text style={s.msg}>{n === 0 ? `${p.name}さん、今日が誕生日！` : `${p.name}さんの誕生日まで あと${n}日`}</Text>
            <Text style={{ color: '#dfe3ff', fontSize: 13 }}>
              {ws.length ? `${ws.length}人がお祝い中` : n === 0 ? 'まだお祝いが少なめです' : '寄せ書きは当日に届きます'}
            </Text>
          </View>
          <View style={[StyleSheet.absoluteFill, { flexDirection: 'row' }]}>
            <Pressable style={{ flex: 1 }} onPress={() => go(-1)} accessibilityLabel="前の人" />
            <Pressable style={{ flex: 2 }} onPress={() => go(1)} accessibilityLabel="次の人" />
          </View>
        </View>

        {/* 届いている寄せ書き */}
        {ws.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 12, paddingBottom: 10 }}>
            {ws.map((w) => (
              <View key={w.id} style={s.wish}>
                <Text style={{ color: '#fff', fontWeight: '800', fontSize: 12 }}>{w.stamp} {w.from === 'me' ? 'あなた' : st.friend(w.from)?.name}</Text>
                <Text style={{ color: '#e8e8f0', fontSize: 13 }} numberOfLines={3}>{w.text}</Text>
              </View>
            ))}
          </ScrollView>
        )}

        {/* 下: 寄せ書きを書く */}
        <View style={{ paddingHorizontal: 12, paddingBottom: insets.bottom + 12 }}>
          {done ? (
            <View style={s.done}><Text style={{ color: C.gold, fontWeight: '800' }}>✓ 寄せ書きを{n === 0 ? '送りました' : '予約しました'}</Text></View>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Pressable style={s.stamp} onPress={() => { fx.tap(); setStamp(STAMPS[(STAMPS.indexOf(stamp) + 1) % STAMPS.length]); }}
                accessibilityLabel={`スタンプを変える（いまは${stamp}）`}>
                <Text style={{ fontSize: 22 }}>{stamp}</Text>
              </Pressable>
              <Input value={text} onChangeText={setText} placeholder={`${p.name}さんへ寄せ書き…`} className="flex-1 rounded-full"
                onFocus={() => setTyping(true)} onBlur={() => setTyping(false)} onSubmitEditing={send} returnKeyType="send" maxLength={80} />
              <Button className="bg-white" onPress={send}><UIText className="text-black">{n === 0 ? '送る' : '予約'}</UIText></Button>
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  bar: { flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,.3)', overflow: 'hidden' },
  fill: { height: 3, backgroundColor: '#fff' },
  center: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: 14, paddingHorizontal: 24 },
  msg: { color: '#fff', fontSize: 20, fontWeight: '900', textAlign: 'center' },
  wish: { width: 170, borderRadius: 16, padding: 10, gap: 4, backgroundColor: 'rgba(255,255,255,.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,.15)' },
  stamp: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,.12)' },
  done: { borderRadius: 999, paddingVertical: 14, alignItems: 'center', borderWidth: 1, borderColor: '#5a4618', backgroundColor: '#1c170c' },
});
