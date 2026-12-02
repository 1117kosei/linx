import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Accelerometer } from 'expo-sensors';
import * as ImagePicker from 'expo-image-picker';
import { useStore } from '../store';
import { C, card } from '../theme';
import { chime, fx } from '../fx';
import { Friend, Photo, shortDate } from '../data';
import { Avatar, PhotoView, Sub } from '../components/ui';
import { Button } from '../components/nativecn/Button';
import { Card } from '../components/nativecn/Card';
import { Input } from '../components/nativecn/Input';
import { Text as UIText } from '../components/nativecn/Text';

type Step = 'idle' | 'search' | 'found' | 'snap' | 'shoot' | 'compose';

/**
 * リンクして撮る:
 * 重ねて振る → 見つかる（何人でも）→ 輪がカチッとはまる（振動＋チャイム）→ 3・2・1で全員同時に撮る → タイトル（任意）→ 全員の今日の投稿に
 * いまはサーバーがないので、見つかる相手と相手側の写真はダミー
 */
export default function LinkFlow({ onClose }: { onClose: () => void }) {
  const st = useStore();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<Step>('idle');
  const [group, setGroup] = useState<Friend[]>([]);
  const [count, setCount] = useState(0);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [title, setTitle] = useState('');
  const solo = group.length === 0;

  const pickSomeone = (n: number) => {
    const pool = st.friends.filter((f) => !group.some((g) => g.id === f.id));
    const close = pool.filter((f) => f.close);
    const src = close.length ? close : pool;
    const add: Friend[] = [];
    for (let i = 0; i < n && src.length; i++) add.push(src.splice(Math.floor(Math.random() * src.length), 1)[0]);
    return add;
  };

  const found = (n = 1) => {
    fx.tap();
    setGroup((g) => [...g, ...pickSomeone(n)]);
    setStep('found');
  };

  // 振ったら見つかる（実機のみ。Web やシミュレーターは「振ったことにする」ボタン）
  useEffect(() => {
    if (step !== 'search' || Platform.OS === 'web') return;
    let last = 0;
    Accelerometer.setUpdateInterval(60);
    const sub = Accelerometer.addListener(({ x, y, z }) => {
      const g = Math.sqrt(x * x + y * y + z * z);
      const now = Date.now();
      if (g > 1.9 && now - last > 800) {
        last = now;
        found(group.length ? 1 : Math.random() < 0.3 ? 2 : 1);
      }
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const shoot = async () => {
    for (const n of [3, 2, 1]) {
      setCount(n);
      fx.tap();
      await new Promise((r) => setTimeout(r, 650));
    }
    setCount(0);
    // カメラがないときのダミー: 全員同じ場面（同じ時間・同じ空）の別の角度
    const scene = Math.floor(Math.random() * 11);
    let mine: Photo = { kind: 'placeholder', seed: scene * 10 };
    try {
      if (Platform.OS !== 'web') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (perm.granted) {
          const res = await ImagePicker.launchCameraAsync({ quality: 0.7, cameraType: ImagePicker.CameraType.front });
          if (!res.canceled && res.assets[0]) mine = { kind: 'uri', uri: res.assets[0].uri };
        }
      }
    } catch {
      // シミュレーターなどカメラがないときはダミー写真
    }
    const parts: Photo[] = [mine, ...group.map((_, i) => ({ kind: 'placeholder' as const, seed: scene * 10 + i + 1 }))];
    setPhoto(parts.length === 1 ? mine : { kind: 'composite', parts });
    setStep('compose');
  };

  const submit = () => {
    if (!photo) return;
    const post = st.addLinkPost(group.map((g) => g.id), title.trim(), photo);
    st.show(solo ? '今日の投稿をしました' : `${st.names(group.map((g) => g.id))}と投稿しました！`);
    onClose();
    // 投稿したらすぐ、ストーリー用の1枚を作る画面へ（前の画面が閉じきってから開く）
    setTimeout(() => st.setShareId(post.id), Platform.OS === 'web' ? 50 : 450);
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
      <View style={s.head}>
        <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="閉じる"><Text style={{ color: C.ink, fontSize: 26 }}>×</Text></Pressable>
        <Text style={{ color: C.ink, fontWeight: '800', fontSize: 16 }}>リンクして撮る</Text>
        <View style={{ width: 26 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 18, paddingBottom: insets.bottom + 40, flexGrow: 1 }}>
        {step === 'idle' && (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18 }}>
            <BigRings joined={false} />
            <Text style={s.big}>今日会った人と{'\n'}スマホを重ねて、軽く振ろう</Text>
            <Sub style={{ textAlign: 'center', fontSize: 13 }}>何人でもいっしょにリンクできます。{'\n'}リンクしたら、全員のスマホで同時に撮ります</Sub>
            <Button size="lg" className="self-stretch" onPress={() => { fx.tap(); setStep('search'); }}><UIText>リンクをはじめる</UIText></Button>
            <Sub style={{ textAlign: 'center' }}>会えなかった日も、みんなの投稿は見られます</Sub>
          </View>
        )}

        {step === 'search' && (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 22 }}>
            <Pulse />
            <Text style={s.big}>重ねたまま、いっしょに振って…</Text>
            <Sub style={{ textAlign: 'center' }}>同じ時間に振った人を探しています</Sub>
            <Button variant="outline" onPress={() => found(group.length ? 1 : 2)}><UIText className="text-primary">（デモ）振ったことにする</UIText></Button>
          </View>
        )}

        {step === 'found' && (
          <View style={{ gap: 18 }}>
            <Text style={s.big}>見つかりました</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {group.map((f) => (
                <View key={f.id} style={s.chip}>
                  <Avatar f={f} size={28} />
                  <Text style={{ color: C.ink, fontWeight: '700' }}>{f.name}</Text>
                  <Pressable hitSlop={8} onPress={() => setGroup((g) => g.filter((x) => x.id !== f.id))} accessibilityLabel={`${f.name}を外す`}>
                    <Text style={{ color: C.muted, fontSize: 16 }}>×</Text>
                  </Pressable>
                </View>
              ))}
              <Pressable style={s.add} onPress={() => setStep('search')}><Text style={{ color: C.accent, fontWeight: '700', fontSize: 13 }}>＋ ほかの人も振って追加</Text></Pressable>
            </View>
            <Button size="lg" disabled={!group.length} onPress={() => setStep('snap')}>
              <UIText>{group.length ? `${group.length + 1}人でリンクする` : '相手を探してください'}</UIText>
            </Button>
          </View>
        )}

        {step === 'snap' && <Snap people={group.length + 1} onDone={() => setStep('shoot')} />}

        {step === 'shoot' && (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20 }}>
            {count ? (
              <Text style={{ color: C.ink, fontSize: 120, fontWeight: '900' }}>{count}</Text>
            ) : (
              <>
                <Text style={s.big}>{solo ? '今日の1枚を撮ろう' : `${st.names(group.map((g) => g.id))}と\n同時に撮ります`}</Text>
                <Sub style={{ textAlign: 'center' }}>{solo ? '空でも、机でも、足元でもOK' : '3・2・1 で全員のスマホが同時にシャッター'}</Sub>
                <Pressable style={s.shutter} onPress={shoot} accessibilityLabel="撮る"><View style={s.shutterIn} /></Pressable>
              </>
            )}
          </View>
        )}

        {step === 'compose' && photo && (
          <View style={{ gap: 14 }}>
            <View style={{ width: '100%', aspectRatio: photo.kind === 'composite' ? 3 / 4 : 4 / 3, borderRadius: 16, overflow: 'hidden' }}>
              <PhotoView photo={photo} labels={photo.kind === 'composite' ? ['あなた', ...group.map((g) => g.name)] : undefined} />
            </View>
            <Card className="flex-row items-center gap-2.5 px-4 py-1">
              <Text style={{ color: C.accent, fontWeight: '900', fontSize: 18 }}>{shortDate(0)}</Text>
              <Input
                value={title}
                onChangeText={setTitle}
                placeholder="今日にタイトルをつけるなら？（なくてもOK）"
                className="flex-1 border-0 bg-transparent px-0"
                maxLength={30}
              />
            </Card>
            <Button size="lg" onPress={submit}>
              <UIText>{solo ? '投稿する' : `${group.length + 1}人の今日の投稿にする`}</UIText>
            </Button>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

/** 2つの輪。joined で重なる */
function BigRings({ joined, anim }: { joined: boolean; anim?: Animated.Value }) {
  const v = anim ?? new Animated.Value(joined ? 1 : 0);
  const l = v.interpolate({ inputRange: [0, 1], outputRange: [-70, -26] });
  const r = v.interpolate({ inputRange: [0, 1], outputRange: [70, 26] });
  return (
    <View style={{ width: 260, height: 130, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={[s.bigRing, { borderColor: C.ink, transform: [{ translateX: l }] }]} />
      <Animated.View style={[s.bigRing, { borderColor: C.accent, transform: [{ translateX: r }] }]} />
    </View>
  );
}

/** 左右から輪が寄ってカチッとはまる → 振動＋チャイム */
function Snap({ people, onDone }: { people: number; onDone: () => void }) {
  const v = useRef(new Animated.Value(0)).current;
  const flash = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 520, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(() => {
      fx.snap();
      chime(people);
      Animated.sequence([
        Animated.timing(flash, { toValue: 1, duration: 120, useNativeDriver: true }),
        Animated.timing(flash, { toValue: 0, duration: 600, useNativeDriver: true }),
      ]).start();
      setTimeout(onDone, 1300);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: C.accent, opacity: flash.interpolate({ inputRange: [0, 1], outputRange: [0, 0.25] }) }]} />
      <Animated.View style={{ transform: [{ scale: flash.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] }) }] }}>
        <BigRings joined anim={v} />
      </Animated.View>
    </View>
  );
}

function Pulse() {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.timing(v, { toValue: 1, duration: 1400, useNativeDriver: true }));
    a.start();
    return () => a.stop();
  }, [v]);
  return (
    <View style={{ width: 200, height: 200, alignItems: 'center', justifyContent: 'center' }}>
      {[0, 1].map((k) => (
        <Animated.View key={k} style={[s.pulse, {
          opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0] }),
          transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.4 + k * 0.2, 1.4 + k * 0.2] }) }],
        }]} />
      ))}
      <View style={{ width: 70, height: 70, borderRadius: 35, borderWidth: 6, borderColor: C.accent }} />
    </View>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, height: 48 },
  big: { color: C.ink, fontSize: 22, fontWeight: '800', textAlign: 'center', lineHeight: 32 },
  btn: { backgroundColor: C.accent, borderRadius: 999, paddingVertical: 15, paddingHorizontal: 28, alignItems: 'center', alignSelf: 'stretch' },
  btnText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  ghost: { borderWidth: 1, borderColor: C.line, borderRadius: 999, paddingVertical: 10, paddingHorizontal: 18 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.surface, borderColor: C.line, borderWidth: 1, borderRadius: 999, paddingVertical: 4, paddingLeft: 4, paddingRight: 10 },
  add: { borderWidth: 1.5, borderColor: C.accent, borderStyle: 'dashed', borderRadius: 999, paddingVertical: 8, paddingHorizontal: 12 },
  bigRing: { position: 'absolute', width: 100, height: 100, borderRadius: 50, borderWidth: 12 },
  pulse: { position: 'absolute', width: 180, height: 180, borderRadius: 90, borderWidth: 2, borderColor: C.accent },
  shutter: { width: 84, height: 84, borderRadius: 42, borderWidth: 5, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  shutterIn: { width: 64, height: 64, borderRadius: 32, backgroundColor: C.accent },
});
