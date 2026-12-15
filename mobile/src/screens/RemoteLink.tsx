import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { useStore } from '../store';
import { C } from '../theme';
import { chime, fx } from '../fx';
import { Friend, Photo, shortDate } from '../data';
import { Avatar, PhotoView, Sub } from '../components/ui';
import { Button } from '../components/nativecn/Button';
import { Card } from '../components/nativecn/Card';
import { Input } from '../components/nativecn/Input';
import { Text as UIText } from '../components/nativecn/Text';

type Step = 'calling' | 'connected' | 'shoot' | 'compose';

/**
 * 遠隔リンク: 会えない日に、チャットから電話みたいに呼んで、2人のスマホで同時に撮る。
 * 会ってするリンクとは別もの: 同じ人とは1日1回まで、リンク回数・Skyの星には数えない（思い出として残るだけ）。
 * 写真は離れた2つの場所を左右に並べる。輪は点線（離れてつながっている）。
 * いまはサーバーがないので、相手は少しすると出る（ダミー）
 */
export default function RemoteLink({ f, onClose }: { f: Friend; onClose: () => void }) {
  const st = useStore();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<Step>('calling');
  const [count, setCount] = useState(0);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [title, setTitle] = useState('');

  // 呼び出し → 相手が出る（デモ）
  useEffect(() => {
    if (step !== 'calling') return;
    const t = setTimeout(() => setStep('connected'), 2600);
    return () => clearTimeout(t);
  }, [step]);

  const shoot = async () => {
    for (const n of [3, 2, 1]) {
      setCount(n);
      fx.tap();
      await new Promise((r) => setTimeout(r, 650));
    }
    setCount(0);
    // 離れているので場面はそれぞれちがう
    const a = Math.floor(Math.random() * 11);
    const b = (a + 1 + Math.floor(Math.random() * 10)) % 11;
    let mine: Photo = { kind: 'placeholder', seed: a * 10 };
    try {
      if (Platform.OS !== 'web') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (perm.granted) {
          const res = await ImagePicker.launchCameraAsync({ quality: 0.7, cameraType: ImagePicker.CameraType.front });
          if (!res.canceled && res.assets[0]) mine = { kind: 'uri', uri: res.assets[0].uri };
        }
      }
    } catch {
      // カメラがないときはダミー写真
    }
    setPhoto({ kind: 'composite', side: true, parts: [mine, { kind: 'placeholder', seed: b * 10 + 1 }] });
    setStep('compose');
  };

  const submit = () => {
    if (!photo) return;
    const post = st.addRemotePost(f.id, title.trim(), photo);
    st.send(f.id, `🔗 遠隔リンクして撮りました${title.trim() ? `「${title.trim()}」` : ''}`);
    st.show(`${f.name}と遠隔リンクしました`);
    onClose();
    setTimeout(() => st.setShareId(post.id), Platform.OS === 'web' ? 50 : 450);
  };

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: C.bg, paddingTop: insets.top, zIndex: 50 }]}>
      <View style={s.head}>
        <View style={{ width: 26 }} />
        <Text style={{ color: C.ink, fontWeight: '800', fontSize: 16 }}>遠隔リンク</Text>
        {step === 'compose' ? (
          <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="閉じる"><Text style={{ color: C.ink, fontSize: 26 }}>×</Text></Pressable>
        ) : <View style={{ width: 26 }} />}
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 18, paddingBottom: insets.bottom + 40, flexGrow: 1 }}>
        {step === 'calling' && (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 22 }}>
            <Calling f={f} />
            <Text style={s.big}>{f.name}を呼び出し中…</Text>
            <Sub style={{ textAlign: 'center' }}>出てくれたら、2人のスマホで同時に撮ります{'\n'}遠隔リンクは同じ人と1日1回まで</Sub>
            <Pressable onPress={() => { fx.tap(); onClose(); }} style={s.hang} accessibilityLabel="やめる">
              <Text style={{ color: '#fff', fontWeight: '800' }}>やめる</Text>
            </Pressable>
          </View>
        )}

        {step === 'connected' && (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 22 }}>
            <DashedLink a={st.me} b={f} />
            <Text style={s.big}>{f.name}とつながりました</Text>
            <Sub style={{ textAlign: 'center' }}>離れていても、同じ瞬間を1枚に。{'\n'}リンク回数には数えず、思い出として残ります</Sub>
            <Button size="lg" className="self-stretch" onPress={() => { fx.tap(); setStep('shoot'); }}><UIText>同時に撮る</UIText></Button>
          </View>
        )}

        {step === 'shoot' && (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20 }}>
            {count ? (
              <>
                <Text style={{ color: C.ink, fontSize: 120, fontWeight: '900' }}>{count}</Text>
                <Sub style={{ textAlign: 'center' }}>{f.name}の画面も同じカウント中</Sub>
              </>
            ) : (
              <>
                <Text style={s.big}>{`${f.name}と\n同時に撮ります`}</Text>
                <Sub style={{ textAlign: 'center' }}>どちらかが押せばOK。2人のスマホが{'\n'}3・2・1 で同時にシャッター</Sub>
                <Pressable style={s.shutter} onPress={shoot} accessibilityLabel="撮る"><View style={s.shutterIn} /></Pressable>
              </>
            )}
          </View>
        )}

        {step === 'compose' && photo && (
          <View style={{ gap: 14 }}>
            <View style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 16, overflow: 'hidden' }}>
              <PhotoView photo={photo} labels={['あなた', f.name]} />
              <View pointerEvents="none" style={s.farTag}><RemoteMark size={14} /><Text style={s.farText}>とおくから</Text></View>
            </View>
            <Card className="flex-row items-center gap-2.5 px-4 py-1">
              <Text style={{ color: C.accent, fontWeight: '900', fontSize: 18 }}>{shortDate(0)}</Text>
              <Input value={title} onChangeText={setTitle} placeholder="今日にタイトルをつけるなら？（なくてもOK）" className="flex-1 border-0 bg-transparent px-0" maxLength={30} />
            </Card>
            <Button size="lg" onPress={submit}><UIText>2人の今日の投稿にする</UIText></Button>
            <Button variant="outline" size="lg" onPress={() => { fx.tap(); setPhoto(null); setStep('shoot'); }}>
              <UIText>2人で撮り直す</UIText>
            </Button>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

/** 遠隔リンクの印: 点線の輪2つ（離れてつながっている） */
export function RemoteMark({ size = 16, color = C.accent }: { size?: number; color?: string }) {
  const r = size * 0.72;
  const bw = Math.max(1.5, size * 0.13);
  return (
    <View style={{ width: size * 1.3, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ position: 'absolute', left: 0, width: r, height: r, borderRadius: r / 2, borderWidth: bw, borderColor: C.ink, borderStyle: 'dashed' }} />
      <View style={{ position: 'absolute', right: 0, width: r, height: r, borderRadius: r / 2, borderWidth: bw, borderColor: color, borderStyle: 'dashed' }} />
    </View>
  );
}

/** 呼び出し中: 相手のアイコンのまわりに点線の輪が広がる */
function Calling({ f }: { f: Friend }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.timing(v, { toValue: 1, duration: 1500, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    a.start();
    const buzz = setInterval(() => fx.tap(), 1500);
    return () => { a.stop(); clearInterval(buzz); };
  }, [v]);
  return (
    <View style={{ width: 220, height: 220, alignItems: 'center', justifyContent: 'center' }}>
      {[0, 1].map((k) => (
        <Animated.View key={k} style={[s.wave, {
          opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.8, 0] }),
          transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.55 + k * 0.2, 1.25 + k * 0.2] }) }],
        }]} />
      ))}
      <Avatar f={f} size={104} />
    </View>
  );
}

/** つながった: 点線の輪が左右から寄ってきて、触れずにカチッと止まる（振動＋チャイム） */
function DashedLink({ a, b }: { a: Friend; b: Friend }) {
  const v = useRef(new Animated.Value(0)).current;
  const flash = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 520, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(({ finished }) => {
      if (!finished) return;
      fx.snap();
      chime(2);
      flash.setValue(1);
      Animated.timing(flash, { toValue: 0, duration: 700, useNativeDriver: true }).start();
    });
  }, [v, flash]);
  const D = 112;
  const ring = (f: Friend, dir: 1 | -1) => (
    <Animated.View style={{ width: D, height: D, alignItems: 'center', justifyContent: 'center', marginLeft: dir === 1 ? -D * 0.22 : 0,
      transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [dir * 90, 0] }) }] }}>
      <View style={{ position: 'absolute', width: D, height: D, borderRadius: D / 2, borderWidth: 9, borderColor: f.color, borderStyle: 'dashed' }} />
      <Avatar f={f} size={D * 0.52} />
    </Animated.View>
  );
  return (
    <View style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: 12 }}>
      <Animated.View style={[s.glow, { opacity: flash.interpolate({ inputRange: [0, 1], outputRange: [0, 0.3] }) }]} />
      <Animated.View style={{ flexDirection: 'row', transform: [{ scale: flash.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }) }] }}>
        {ring(a, -1)}
        {ring(b, 1)}
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, height: 48 },
  big: { color: C.ink, fontSize: 22, fontWeight: '800', textAlign: 'center', lineHeight: 32 },
  wave: { position: 'absolute', width: 200, height: 200, borderRadius: 100, borderWidth: 2, borderColor: C.accent, borderStyle: 'dashed' },
  hang: { backgroundColor: '#e5484d', borderRadius: 999, paddingVertical: 14, paddingHorizontal: 40, marginTop: 8 },
  glow: { position: 'absolute', width: 240, height: 170, borderRadius: 120, backgroundColor: C.accent },
  shutter: { width: 84, height: 84, borderRadius: 42, borderWidth: 5, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  shutterIn: { width: 64, height: 64, borderRadius: 32, backgroundColor: C.accent },
  farTag: { position: 'absolute', top: 10, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 999, paddingVertical: 4, paddingHorizontal: 10 },
  farText: { color: '#fff', fontWeight: '800', fontSize: 12 },
});
