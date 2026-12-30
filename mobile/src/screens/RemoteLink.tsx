import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { REMOTE_UNLOCK, useStore } from '../store';
import { C } from '../theme';
import { fx, linkSound } from '../fx';
import { Friend, Group, Photo, sampleBack, shortDate } from '../data';
import { Avatar, AvatarPile, Sub, Together } from '../components/ui';
import { FilmSwitch } from '../components/FilmSwitch';
import { Retake } from '../components/Retake';
import { partOf, swapFirst, TurnPhoto } from '../components/TurnPhoto';
import { useFilm } from '../film';
import { Button } from '../components/nativecn/Button';
import { Card } from '../components/nativecn/Card';
import { PickRow } from '../components/PickRow';
import { Input } from '../components/nativecn/Input';
import { Text as UIText } from '../components/nativecn/Text';

type Step = 'pick' | 'calling' | 'call' | 'compose';

/**
 * 遠隔リンク: 会えない日に、チャットから電話をかけて、声でつながったまま2人で同時に撮る。
 * 通話中にどちらかがシャッターを押すと、2人のスマホが3・2・1で同時に撮る。撮って投稿したあとも通話は続き、切るまで話せる。
 * 会ってするリンクとは別もの: 同じ人とは1日1回まで、リンク回数・Skyの星には数えない（思い出として残るだけ）。
 * 写真は離れた2つの場所を左右に並べる。輪は点線（離れてつながっている）。
 * グループ（group あり）のときは、呼ぶ人をえらぶ → 出た人から輪がつながる → 出ている全員で同時に撮る。
 * 呼べるのは会って1回でもリンクした人だけ。1日1回はグループごとに数え、1対1の回数とは別。4人以上は撮り直しなし（会ってするリンクと同じ）。
 * いまはサーバーがないので、相手は少しすると出て、しばらく押さないと相手が押す（ダミー。声も流れない）
 */
export default function RemoteLink({ fs, group, onClose }: { fs: Friend[]; group?: Group; onClose: () => void }) {
  const st = useStore();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<Step>(group ? 'pick' : 'calling');
  /** 呼んでいる人（グループでは最初の画面でえらぶ） */
  const [callees, setCallees] = useState<Friend[]>(() => fs.filter((f) => !group || !st.remoteLeft(f.id)));
  /** 電話に出た人 */
  const [joined, setJoined] = useState<Friend[]>([]);
  const joinedRef = useRef(joined);
  joinedRef.current = joined;
  /** 写真に写った人（撮った瞬間に出ていた人） */
  const [shotWith, setShotWith] = useState<Friend[]>([]);
  const [count, setCount] = useState(0);
  const [presser, setPresser] = useState('me');
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [title, setTitle] = useState('');
  const [posted, setPosted] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState(true);
  const [secs, setSecs] = useState(0);
  const shooting = useRef(false);

  const title1 = group ? group.name : fs[0].name;
  // フィルムの色。もとの写真は photo に残しておくので、いつでも戻せる
  const [innerFront, setInnerFront] = useState(false); // 自分の写真は、内カメを表にするか
  const [film, setFilm] = useState(false);
  const { shown: look, busy: developing } = useFilm(photo, film);
  const canRetake = shotWith.length + 1 <= 3; // 4人以上は一発勝負

  // 呼び出し → 相手が1人ずつ出る（デモ）
  const ringing = step !== 'pick';
  useEffect(() => {
    if (!ringing) return;
    const ts = callees.map((f, i) => setTimeout(() => {
      fx.snap();
      linkSound(i + 2);
      setJoined((js) => [...js, f]);
      if (i === 0) setStep('call');
    }, 2600 + i * 1500));
    return () => ts.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ringing]);

  // 通話時間（出てから切るまで。撮っている間も続く）
  const live = step === 'call' || step === 'compose';
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => setSecs((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [live]);

  const shoot = async (who: string) => {
    if (shooting.current) return;
    shooting.current = true;
    setPresser(who);
    for (const n of [3, 2, 1]) {
      setCount(n);
      fx.tick();
      await new Promise((r) => setTimeout(r, 650));
    }
    setCount(0);
    fx.shutter();
    const withs = joinedRef.current;
    // 離れているので場面はそれぞれちがう（11場面から重ならないように）
    const a = Math.floor(Math.random() * 11);
    const step1 = 1 + Math.floor(Math.random() * 10);
    let mine: Photo = { kind: 'placeholder', seed: a * 10 };
    try {
      if (Platform.OS !== 'web') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (perm.granted) {
          const res = await ImagePicker.launchCameraAsync({ quality: 0.7, cameraType: ImagePicker.CameraType.back });
          if (!res.canceled && res.assets[0]) mine = { kind: 'uri', uri: res.assets[0].uri };
        }
      }
    } catch {
      // カメラがないときはダミー写真
    }
    setShotWith(withs);
    setInnerFront(false);
    setPhoto({ kind: 'composite', side: true, parts: [mine, ...withs.map((_, i): Photo => ({ kind: 'placeholder', seed: ((a + step1 * (i + 1)) % 11) * 10 + ((i + 1) % 4) }))] });
    setStep('compose');
    shooting.current = false;
  };

  // デモ: しばらくこちらが押さないと、相手が押す
  useEffect(() => {
    if (step !== 'call' || posted || photo) return;
    const t = setTimeout(() => shoot(joinedRef.current[Math.floor(Math.random() * joinedRef.current.length)].id), 12000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, posted, photo, joined.length]);

  const faces = sampleBack(['me', ...shotWith.map((f) => f.id)]);
  const submit = () => {
    if (!photo) return;
    const post = st.addRemotePost(shotWith.map((f) => f.id), title.trim(), innerFront ? swapFirst(look!, faces) : look!, group?.id, innerFront ? swapFirst(faces, look!) : faces);
    st.send(group ? group.id : fs[0].id, `🔗 ${group ? `${shotWith.length + 1}人で` : ''}遠隔リンクして撮りました${title.trim() ? `「${title.trim()}」` : ''}`);
    setPosted(post.id);
    setStep('call'); // 投稿しても通話はそのまま
  };

  const hangUp = () => {
    fx.tap();
    const id = posted;
    onClose();
    if (id) {
      st.show(`${title1}と遠隔リンクしました（${clock(secs)}話しました）`);
      setTimeout(() => st.setShareId(id), Platform.OS === 'web' ? 50 : 450);
    }
  };

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: C.bg, paddingTop: insets.top, zIndex: 50 }]}>
      {step === 'compose' ? (
        <CallBar fs={joined} name={title1} secs={secs} muted={muted} onMute={() => setMuted((m) => !m)} onHang={hangUp} />
      ) : (
        <View style={s.head}><Text style={{ color: C.ink, fontWeight: '800', fontSize: 16 }}>{group ? 'グループ遠隔リンク' : '遠隔リンク'}</Text></View>
      )}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20, gap: 18, paddingBottom: insets.bottom + 40, flexGrow: 1 }}>
        {step === 'pick' && group && (
          <PickCallees name={group.name} fs={fs} on={callees} setOn={setCallees} onCall={() => { fx.tap(); setStep('calling'); }} onClose={onClose} />
        )}

        {step === 'calling' && (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 22 }}>
            <Calling fs={callees} />
            <Text style={s.big}>{title1}に電話しています…</Text>
            <Sub style={{ textAlign: 'center' }}>出てくれたら、話しながら{group ? 'みんなで' : '2人で'}同時に撮れます{'\n'}{group ? 'グループの遠隔リンクは1日1回まで' : '遠隔リンクは同じ人と1日1回まで'}</Sub>
            <HangBtn onPress={() => { fx.tap(); onClose(); }} label="やめる" />
          </View>
        )}

        {step === 'call' && (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'space-between', gap: 18 }}>
            <View style={{ alignItems: 'center', gap: 6, marginTop: 8 }}>
              {group ? <GroupRings me={st.me} fs={callees} joined={joined} intro={!photo && !posted} /> : <DashedLink a={st.me} b={fs[0]} intro={!photo && !posted} />}
              <Text style={{ color: C.ink, fontSize: 22, fontWeight: '800', textAlign: 'center' }}>{title1}</Text>
              <Text style={{ color: C.accent, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{group ? `${joined.length + 1}人で` : ''}通話中 {clock(secs)}</Text>
              <Voice muted={muted} />
            </View>

            {count ? (
              <View style={{ alignItems: 'center' }}>
                <Text style={{ color: C.ink, fontSize: 110, fontWeight: '900', lineHeight: 120 }}>{count}</Text>
                <Sub style={{ textAlign: 'center' }}>{presser === 'me' ? 'あなたが押しました' : `${st.friend(presser)?.name ?? ''}が押しました`}。{group ? 'みんな' : '2人'}の画面で同じカウント中</Sub>
              </View>
            ) : posted ? (
              <View style={{ alignItems: 'center', gap: 6 }}>
                <Text style={{ color: C.ink, fontWeight: '800', fontSize: 16 }}>今日の1枚を投稿しました</Text>
                <Sub style={{ textAlign: 'center' }}>このまま話せます。切ったらシェア画面が開きます</Sub>
              </View>
            ) : (
              <View style={{ alignItems: 'center', gap: 12 }}>
                <Sub style={{ textAlign: 'center' }}>{group
                  ? `話しながら、誰か1人が押せばOK\n${joined.length + 1}人のスマホが 3・2・1 で同時にシャッター${joined.length + 1 > 3 ? '\n4人以上は撮り直しなしの一発勝負！' : ''}`
                  : '話しながら、どちらかが押せばOK\n2人のスマホが 3・2・1 で同時にシャッター'}</Sub>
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
            <View style={{ width: '100%', borderRadius: 16, overflow: 'hidden' }}>
              <Together photo={look!} first={<TurnPhoto outer={partOf(look!)} inner={partOf(faces)} on={innerFront} onTurn={setInnerFront} top={shotWith.length > 3} />} labels={['あなた', ...shotWith.map((f) => f.name)]} />
              <FarTag />
            </View>
            <FilmSwitch on={film} onChange={setFilm} />
            <Card className="flex-row items-center gap-2.5 px-4 py-1">
              <Text style={{ color: C.accent, fontWeight: '900', fontSize: 18 }}>{shortDate(0)}</Text>
              <Input value={title} onChangeText={setTitle} placeholder="今日にタイトルをつけるなら？（なくてもOK）" className="flex-1 border-0 bg-transparent px-0" maxLength={30} />
            </Card>
            {canRetake ? (
              <Retake label={shotWith.length > 1 ? 'みんなで撮り直す' : '2人で撮り直す'} onRetake={() => { setPhoto(null); setStep('call'); shoot('me'); }} />
            ) : (
              <Sub style={{ textAlign: 'center' }}>4人以上は一発勝負。この1枚が今日の思い出です</Sub>
            )}
          </View>
        )}
      </ScrollView>
      {step === 'compose' && photo && (
        <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: insets.bottom + 16, backgroundColor: C.bg }}>
          <Button size="lg" disabled={developing} onPress={submit}><UIText>{`${shotWith.length + 1}人の今日の投稿にする`}</UIText></Button>
        </View>
      )}
    </View>
  );
}

const clock = (t: number) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;

/** 撮ったあとのタイトル入力中も、上に通話中のバー */
function CallBar({ fs, name, secs, muted, onMute, onHang }: { fs: Friend[]; name: string; secs: number; muted: boolean; onMute: () => void; onHang: () => void }) {
  return (
    <View style={s.callBar}>
      <AvatarPile fs={fs.slice(0, 3)} size={28} />
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ color: C.ink, fontWeight: '800', fontSize: 13 }}>{name}と通話中</Text>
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
export function RemoteMark({ size = 16, color = C.accent, ink = C.ink }: { size?: number; color?: string; ink?: string }) {
  const r = size * 0.72;
  const bw = Math.max(1.5, size * 0.13);
  return (
    <View style={{ width: size * 1.3, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ position: 'absolute', left: 0, width: r, height: r, borderRadius: r / 2, borderWidth: bw, borderColor: ink, borderStyle: 'dashed' }} />
      <View style={{ position: 'absolute', right: 0, width: r, height: r, borderRadius: r / 2, borderWidth: bw, borderColor: color, borderStyle: 'dashed' }} />
    </View>
  );
}

/** 写真の上に付ける「とおくから」の印 */
export const FarTag = () => <View pointerEvents="none" style={s.farTag}><RemoteMark size={14} color="#fff" ink="#fff" /><Text style={s.farText}>とおくから</Text></View>;

/** グループ遠隔リンクの最初の画面: 今日呼ぶ人をえらぶ。会ってリンクした回数が足りない人は、あと何回かを出す */
export function PickCallees({ name, fs, on, setOn, onCall, onClose, silent }:
  { /** 声なし（本物のサーバー） */ silent?: boolean; name: string; fs: Friend[]; on: Friend[]; setOn: (f: Friend[]) => void; onCall: () => void; onClose: () => void }) {
  const st = useStore();
  return (
    <View style={{ flex: 1, gap: 14 }}>
      <View style={{ gap: 6, marginBottom: 4 }}>
        <Text style={s.big}>{name}のみんなと{'\n'}{silent ? '離れたまま撮ろう' : '電話しながら撮ろう'}</Text>
        <Sub style={{ textAlign: 'center' }}>会って{REMOTE_UNLOCK}回リンクした人を呼べます</Sub>
      </View>
      <View style={{ gap: 8 }}>
        {fs.map((f) => {
          const left = st.remoteLeft(f.id);
          return (
            <PickRow key={f.id} f={f} on={on.some((x) => x.id === f.id)} disabled={left > 0} sub={left ? `あと${left}回会ってリンクすると呼べます` : undefined}
              onPress={() => setOn(on.some((x) => x.id === f.id) ? on.filter((x) => x.id !== f.id) : fs.filter((x) => x.id === f.id || on.includes(x)))} />
          );
        })}
      </View>
      <View style={{ flex: 1 }} />
      <Button size="lg" disabled={on.length < 2} onPress={onCall}><UIText>{on.length < 2 ? '2人以上えらんでください' : silent ? `${on.length}人を呼ぶ` : `${on.length}人に電話する`}</UIText></Button>
      <Button variant="ghost" onPress={() => { fx.tap(); onClose(); }}><UIText className="text-muted-foreground">やめる</UIText></Button>
    </View>
  );
}

/** グループの通話中: 点線の輪が人数分ならぶ。まだ出ていない人はうすく「呼び出し中」 */
export function GroupRings({ me, fs, joined, intro }: { me: Friend; fs: Friend[]; joined: Friend[]; intro: boolean }) {
  const D = fs.length <= 3 ? 72 : 62;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', rowGap: 10, columnGap: 8, paddingVertical: 8 }}>
      {[me, ...fs].map((f) => <GroupRing key={f.id} f={f} D={D} on={f.id === me.id || joined.some((x) => x.id === f.id)} intro={intro} />)}
    </View>
  );
}

function GroupRing({ f, D, on, intro }: { f: Friend; D: number; on: boolean; intro: boolean }) {
  const v = useRef(new Animated.Value(on && !intro ? 1 : 0)).current;
  useEffect(() => {
    if (on) Animated.spring(v, { toValue: 1, friction: 5, tension: 90, useNativeDriver: true }).start();
  }, [on, v]);
  return (
    <View style={{ width: D + 8, alignItems: 'center', gap: 4 }}>
      <Animated.View style={{ width: D, height: D, alignItems: 'center', justifyContent: 'center',
        opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1], extrapolate: 'clamp' }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }] }}>
        <View style={{ position: 'absolute', width: D, height: D, borderRadius: D / 2, borderWidth: 6, borderColor: on ? f.color : C.line, borderStyle: 'dashed' }} />
        <Avatar f={f} size={D * 0.6} />
      </Animated.View>
      <Text numberOfLines={1} style={{ color: on ? C.ink : C.muted, fontSize: 11, fontWeight: '700' }}>{f.name}</Text>
      <Text style={{ color: C.muted, fontSize: 10, height: 13 }}>{on ? '' : '呼び出し中'}</Text>
    </View>
  );
}

/** 呼び出し中: 相手のアイコンのまわりに点線の輪が広がる */
export function Calling({ fs }: { fs: Friend[] }) {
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
      {fs.length === 1 ? <Avatar f={fs[0]} size={104} /> : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 4, width: fs.length <= 4 ? 124 : 160 }}>
          {fs.map((f) => <Avatar key={f.id} f={f} size={fs.length <= 4 ? 58 : 46} />)}
        </View>
      )}
    </View>
  );
}

/** つながった: 点線の輪が左右から寄ってきて、触れずにカチッと止まる（振動＋リンクの音） */
export function DashedLink({ a, b, intro = true }: { a: Friend; b: Friend; intro?: boolean }) {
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
  shutter: { width: 84, height: 84, borderRadius: 42, borderWidth: 5, borderColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  shutterIn: { width: 64, height: 64, borderRadius: 32, backgroundColor: C.accent },
  farTag: { position: 'absolute', top: 10, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 999, paddingVertical: 4, paddingHorizontal: 10 },
  farText: { color: '#fff', fontWeight: '800', fontSize: 12 },
});
