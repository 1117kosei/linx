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

type Step = 'calling' | 'call' | 'compose';

/**
 * 遠隔リンク: 会えない日に、チャットから電話をかけて、声でつながったまま2人で同時に撮る。
 * 通話中にどちらかがシャッターを押すと、2人のスマホが3・2・1で同時に撮る。撮って投稿したあとも通話は続き、切るまで話せる。
 * 会ってするリンクとは別もの: 同じ人とは1日1回まで、リンク回数・Skyの星には数えない（思い出として残るだけ）。
 * 写真は離れた2つの場所を左右に並べる。輪は点線（離れてつながっている）。
 * いまはサーバーがないので、相手は少しすると出て、しばらく押さないと相手が押す（ダミー。声も流れない）
 */
export default function RemoteLink({ f, onClose }: { f: Friend; onClose: () => void }) {
  const st = useStore();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<Step>('calling');
  const [count, setCount] = useState(0);
  const [presser, setPresser] = useState<'me' | 'them'>('me');
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [title, setTitle] = useState('');
  const [posted, setPosted] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState(true);
  const [secs, setSecs] = useState(0);
  const shooting = useRef(false);

  // 呼び出し → 相手が出る（デモ）
  useEffect(() => {
    if (step !== 'calling') return;
    const t = setTimeout(() => { fx.snap(); chime(2); setStep('call'); }, 2600);
    return () => clearTimeout(t);
  }, [step]);

  // 通話時間（出てから切るまで。撮っている間も続く）
  const live = step !== 'calling';
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => setSecs((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [live]);

  const shoot = async (who: 'me' | 'them') => {
    if (shooting.current) return;
    shooting.current = true;
    setPresser(who);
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
    shooting.current = false;
  };

  // デモ: しばらくこちらが押さないと、相手が押す
  useEffect(() => {
    if (step !== 'call' || posted || photo) return;
    const t = setTimeout(() => shoot('them'), 12000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, posted, photo]);

  const submit = () => {
    if (!photo) return;
    const post = st.addRemotePost(f.id, title.trim(), photo);
    st.send(f.id, `🔗 遠隔リンクして撮りました${title.trim() ? `「${title.trim()}」` : ''}`);
    setPosted(post.id);
    setStep('call'); // 投稿しても通話はそのまま
  };

  const hangUp = () => {
    fx.tap();
    const id = posted;
    onClose();
    if (id) {
      st.show(`${f.name}と遠隔リンクしました（${clock(secs)}話しました）`);
      setTimeout(() => st.setShareId(id), Platform.OS === 'web' ? 50 : 450);
    }
  };

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: C.bg, paddingTop: insets.top, zIndex: 50 }]}>
      {step === 'compose' ? (
        <CallBar f={f} secs={secs} muted={muted} onMute={() => setMuted((m) => !m)} onHang={hangUp} />
      ) : (
        <View style={s.head}><Text style={{ color: C.ink, fontWeight: '800', fontSize: 16 }}>遠隔リンク</Text></View>
      )}
      <ScrollView contentContainerStyle={{ padding: 20, gap: 18, paddingBottom: insets.bottom + 40, flexGrow: 1 }}>
        {step === 'calling' && (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 22 }}>
            <Calling f={f} />
            <Text style={s.big}>{f.name}に電話しています…</Text>
            <Sub style={{ textAlign: 'center' }}>出てくれたら、話しながら2人で同時に撮れます{'\n'}遠隔リンクは同じ人と1日1回まで</Sub>
            <HangBtn onPress={() => { fx.tap(); onClose(); }} label="やめる" />
          </View>
        )}

        {step === 'call' && (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'space-between', gap: 18 }}>
            <View style={{ alignItems: 'center', gap: 6, marginTop: 8 }}>
              <DashedLink a={st.me} b={f} intro={!photo && !posted} />
              <Text style={{ color: C.ink, fontSize: 22, fontWeight: '800' }}>{f.name}</Text>
              <Text style={{ color: C.accent, fontWeight: '800', fontVariant: ['tabular-nums'] }}>通話中 {clock(secs)}</Text>
              <Voice muted={muted} />
            </View>

            {count ? (
              <View style={{ alignItems: 'center' }}>
                <Text style={{ color: C.ink, fontSize: 110, fontWeight: '900', lineHeight: 120 }}>{count}</Text>
                <Sub style={{ textAlign: 'center' }}>{presser === 'me' ? 'あなたが押しました' : `${f.name}が押しました`}。2人の画面で同じカウント中</Sub>
              </View>
            ) : posted ? (
              <View style={{ alignItems: 'center', gap: 6 }}>
                <Text style={{ color: C.ink, fontWeight: '800', fontSize: 16 }}>今日の1枚を投稿しました</Text>
                <Sub style={{ textAlign: 'center' }}>このまま話せます。切ったらシェア画面が開きます</Sub>
              </View>
            ) : (
              <View style={{ alignItems: 'center', gap: 12 }}>
                <Sub style={{ textAlign: 'center' }}>話しながら、どちらかが押せばOK{'\n'}2人のスマホが 3・2・1 で同時にシャッター</Sub>
                <Pressable style={s.shutter} onPress={() => shoot('me')} accessibilityLabel="撮る"><View style={s.shutterIn} /></Pressable>
              </View>
            )}

            <View style={{ flexDirection: 'row', gap: 26, alignItems: 'flex-start' }}>
              <RoundBtn label={muted ? 'ミュート中' : 'ミュート'} on={muted} onPress={() => setMuted((m) => !m)} icon={muted ? '🔇' : '🎙️'} />
              <View style={{ alignItems: 'center', gap: 6 }}><HangBtn round onPress={hangUp} label="切る" /></View>
              <RoundBtn label="スピーカー" on={speaker} onPress={() => setSpeaker((x) => !x)} icon="🔊" />
            </View>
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
            <Button variant="outline" size="lg" onPress={() => { fx.tap(); setPhoto(null); setStep('call'); }}>
              <UIText>2人で撮り直す</UIText>
            </Button>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const clock = (t: number) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;

/** 撮ったあとのタイトル入力中も、上に通話中のバー */
function CallBar({ f, secs, muted, onMute, onHang }: { f: Friend; secs: number; muted: boolean; onMute: () => void; onHang: () => void }) {
  return (
    <View style={s.callBar}>
      <Avatar f={f} size={28} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: C.ink, fontWeight: '800', fontSize: 13 }}>{f.name}と通話中</Text>
        <Text style={{ color: C.accent, fontWeight: '700', fontSize: 12, fontVariant: ['tabular-nums'] }}>{clock(secs)}</Text>
      </View>
      <Pressable onPress={onMute} hitSlop={8} accessibilityLabel="ミュート" style={[s.mini, muted && { backgroundColor: C.ink }]}><Text>{muted ? '🔇' : '🎙️'}</Text></Pressable>
      <Pressable onPress={onHang} hitSlop={8} accessibilityLabel="切る" style={[s.mini, { backgroundColor: '#e5484d' }]}><Text style={{ color: '#fff', fontWeight: '900' }}>✕</Text></Pressable>
    </View>
  );
}

function RoundBtn({ label, icon, on, onPress }: { label: string; icon: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={() => { fx.tap(); onPress(); }} accessibilityLabel={label} style={{ alignItems: 'center', gap: 6 }}>
      <View style={[s.round, on && { backgroundColor: C.ink }]}><Text style={{ fontSize: 24 }}>{icon}</Text></View>
      <Text style={{ color: C.muted, fontSize: 12 }}>{label}</Text>
    </Pressable>
  );
}

function HangBtn({ onPress, label, round }: { onPress: () => void; label: string; round?: boolean }) {
  if (round) {
    return (
      <Pressable onPress={onPress} accessibilityLabel={label} style={{ alignItems: 'center', gap: 6 }}>
        <View style={[s.round, { backgroundColor: '#e5484d', borderColor: '#e5484d' }]}><Text style={{ color: '#fff', fontSize: 26, fontWeight: '900' }}>✕</Text></View>
        <Text style={{ color: C.muted, fontSize: 12 }}>{label}</Text>
      </Pressable>
    );
  }
  return (
    <Pressable onPress={onPress} style={s.hang} accessibilityLabel={label}>
      <Text style={{ color: '#fff', fontWeight: '800' }}>{label}</Text>
    </Pressable>
  );
}

/** 話している感じ: 小さな音の波（デモ）。ミュート中は止まる */
function Voice({ muted }: { muted: boolean }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (muted) { v.setValue(0); return; }
    const a = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 420, useNativeDriver: true }),
      Animated.timing(v, { toValue: 0, duration: 520, useNativeDriver: true }),
    ]));
    a.start();
    return () => a.stop();
  }, [muted, v]);
  return (
    <View style={{ flexDirection: 'row', gap: 4, height: 22, alignItems: 'center', marginTop: 4 }}>
      {[0.5, 0.9, 0.6, 1, 0.7].map((k, i) => (
        <Animated.View key={i} style={{ width: 4, height: 20, borderRadius: 2, backgroundColor: muted ? C.line : C.accent,
          transform: [{ scaleY: v.interpolate({ inputRange: [0, 1], outputRange: [0.25, i % 2 ? k : 1.1 - k] }) }] }} />
      ))}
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
function DashedLink({ a, b, intro = true }: { a: Friend; b: Friend; intro?: boolean }) {
  const v = useRef(new Animated.Value(intro ? 0 : 1)).current;
  const flash = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!intro) return;
    Animated.timing(v, { toValue: 1, duration: 520, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(({ finished }) => {
      if (!finished) return;
      flash.setValue(1);
      Animated.timing(flash, { toValue: 0, duration: 700, useNativeDriver: true }).start();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const D = 96;
  const ring = (f: Friend, dir: 1 | -1) => (
    <Animated.View style={{ width: D, height: D, alignItems: 'center', justifyContent: 'center', marginLeft: dir === 1 ? -D * 0.22 : 0,
      transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [dir * 90, 0] }) }] }}>
      <View style={{ position: 'absolute', width: D, height: D, borderRadius: D / 2, borderWidth: 9, borderColor: f.color, borderStyle: 'dashed' }} />
      <Avatar f={f} size={D * 0.52} />
    </Animated.View>
  );
  return (
    <View style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: 12 }}>
      <Animated.View style={{ flexDirection: 'row', transform: [{ scale: flash.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }) }] }}>
        {ring(a, -1)}
        {ring(b, 1)}
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  head: { alignItems: 'center', justifyContent: 'center', height: 48 },
  big: { color: C.ink, fontSize: 22, fontWeight: '800', textAlign: 'center', lineHeight: 32 },
  wave: { position: 'absolute', width: 200, height: 200, borderRadius: 100, borderWidth: 2, borderColor: C.accent, borderStyle: 'dashed' },
  round: { width: 64, height: 64, borderRadius: 32, borderWidth: 1, borderColor: C.line, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center' },
  mini: { width: 34, height: 34, borderRadius: 17, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center' },
  callBar: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 16, marginTop: 6, padding: 8, paddingLeft: 10, borderRadius: 999, backgroundColor: C.surface, borderWidth: 1, borderColor: C.accent },
  hang: { backgroundColor: '#e5484d', borderRadius: 999, paddingVertical: 14, paddingHorizontal: 40, marginTop: 8 },
  glow: { position: 'absolute', width: 240, height: 170, borderRadius: 120, backgroundColor: C.accent },
  shutter: { width: 84, height: 84, borderRadius: 42, borderWidth: 5, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  shutterIn: { width: 64, height: 64, borderRadius: 32, backgroundColor: C.accent },
  farTag: { position: 'absolute', top: 10, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 999, paddingVertical: 4, paddingHorizontal: 10 },
  farText: { color: '#fff', fontWeight: '800', fontSize: 12 },
});
