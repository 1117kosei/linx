import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, PanResponder, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg from 'react-native-svg';
import { useStore } from '../store';
import { C } from '../theme';
import { chime, fx } from '../fx';
import { agoText, daysUntil, Friend, Photo, Post, Shape, SHAPE_LABEL, shortDate, today } from '../data';
import { Avatar, Logo, ShapeIcon, Sub, Together } from '../components/ui';
import { AIM_SIZE, AimButton } from '../components/AimButton';
import { DayNumber } from '../components/DayNumber';
import { FlipHandle, FlipPage, Side } from '../components/FlipPage';
import { DeletePost } from '../components/DeletePost';
import { AddFriendGlyph, BellGlyph } from '../components/IconBtn';
import { NeonNumber, NeonTogether, NeonWall, SeasonArt, SeasonFall } from '../components/Neon';
import { seasonOf } from '../seasons';
import { LookProvider, PAPER, useLook, useNeonLook } from '../look';
import { useNav } from '../nav';
import { Button } from '../components/nativecn/Button';
import { Input } from '../components/nativecn/Input';
import { Text as UIText } from '../components/nativecn/Text';
import { Sheet, SheetTitle } from '../components/nativecn/Sheet';
import { BirthdayStory } from './BirthdayStory';
import { RemoteMark } from './RemoteLink';

const WD = ['日', '月', '火', '水', '木', '金', '土'];
const PULL = 70;
/** 下の黒いボタンとタブの高さ（App.tsx の TabBar）。裏返るのはその上だけ */
const BAR = 10 + 52 + 52;

/** 日めくりのホーム: 今日の日付がいちばん大きく、その下に今日の写真が続く。横に引っぱると裏返って、同じ並びのまま内カメの写真になる。covered=リンクやシェアの画面が前にある、onNeon=裏（ネオンの秘密基地）になった・表に戻った */
export default function TodayScreen({ covered, onNeon }: { covered: boolean; onNeon: (on: boolean) => void }) {
  const st = useStore();
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const t = today();
  const date = `${t.getMonth() + 1}月${t.getDate()}日 ${WD[t.getDay()]}曜日`;
  // 寄せ書きを送った人は上から消す（その人のページで見られる）
  const wrote = (id: string) => (st.wishes[id] || []).some((w) => w.from === 'me');
  const stars = st.friends.filter((f) => daysUntil(f.month, f.day) === 0 && !wrote(f.id));
  const soon = st.friends
    .filter((f) => { const n = daysUntil(f.month, f.day); return n > 0 && n <= 2 && !wrote(f.id); })
    .sort((a, b) => daysUntil(a.month, a.day) - daysUntil(b.month, b.day));
  const people = [...stars, ...soon];
  // 開いた時点の並びを覚えておく（送って上から消えても、ストーリーの途中で順番がずれないように）
  const [story, setStoryState] = useState<{ list: typeof people; i: number } | null>(null);
  const setStory = (i: number) => { fx.tap(); setStoryState({ list: people, i }); };

  const posts = st.posts.filter((p) => p.dayOffset === 0);
  // 日付に入れるのは、自分が今日いちばん新しく撮った写真（一緒に撮った写真の1枚目が自分の分）
  const mine = posts.find((p) => p.from === 'me');
  const own = mine && (mine.photo.kind === 'composite' ? mine.photo.parts[0] : mine.photo);
  // 裏: 1つでも内カメの写真があれば裏返せる
  const canFlip = posts.some((p) => p.back);
  const [turned, setTurned] = useState<Side>('front');
  const side: Side = canFlip ? turned : 'front';
  const neonLook = useNeonLook(side === 'back', seasonOf(t));
  useEffect(() => { onNeon(side === 'back'); return () => onNeon(false); }, [side, onNeon]);
  const ownBack = mine?.back && (mine.back.kind === 'composite' ? mine.back.parts[0] : mine.back);
  const flip = useRef<FlipHandle>(null);
  const [knows, setKnows] = useState(() => localStorage.getItem('linx.flipped') === '1'); // 1回でも裏返したことがある
  const lists = { front: useRef<React.ComponentRef<typeof ScrollView>>(null), back: useRef<React.ComponentRef<typeof ScrollView>>(null) };
  const [ownOpen, setOwnOpen] = useState(false);
  // 使い方の見本は、まだ1回も投げていない時に、最初の「友達の投稿」だけに出す
  const hintId = st.aimTaught ? undefined : posts.find((p) => !isMine(p))?.id;

  // 引っぱって更新: 下に引くと2つの輪が開き、離すとカチッとはまって更新（リンクの瞬間と同じ振動と音を小さく）
  const scroll = useRef(new Animated.Value(0)).current;
  const scrollY = useRef(0);
  const pull = useRef(new Animated.Value(0)).current;
  const open = useRef(new Animated.Value(0)).current;
  const busy = useRef(false);
  const show = st.show, refresh = st.live?.refresh;
  const pr = useMemo(() => {
    const back = () => Animated.spring(pull, { toValue: 0, useNativeDriver: true, bounciness: 6 }).start(() => { busy.current = false; });
    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) => !busy.current && scrollY.current <= 0 && g.dy > 8 && Math.abs(g.dy) > Math.abs(g.dx) * 1.5,
      onPanResponderMove: (_, g) => {
        const v = Math.max(0, Math.min(120, g.dy * 0.5));
        pull.setValue(v);
        open.setValue(Math.min(1, v / PULL));
      },
      onPanResponderRelease: (_, g) => {
        const v = Math.max(0, Math.min(120, g.dy * 0.5));
        if (v < PULL) { open.setValue(0); back(); return; }
        busy.current = true;
        Animated.timing(pull, { toValue: PULL, duration: 120, useNativeDriver: true }).start();
        Animated.timing(open, { toValue: 0, duration: 260, delay: 120, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(() => {
          fx.snap();
          chime(1);
          refresh?.();
          show('今日を更新しました');
          setTimeout(back, 450);
        });
      },
      onPanResponderTerminate: () => { open.setValue(0); back(); },
    });
  }, [open, pull, show, refresh]);
  const ring = (dir: 1 | -1, color: string) => (
    <Animated.View style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 4, borderColor: color,
      transform: [{ translateX: open.interpolate({ inputRange: [0, 1], outputRange: [-5 * dir, 14 * dir] }) }] }} />
  );
  const past = scroll.interpolate({ inputRange: [180, 230], outputRange: [0, 1], extrapolate: 'clamp' });

  const page = (on: Side) => {
    const look = on === 'back' ? neonLook : PAPER;
    const b = [s.b, { color: look.ink }];
    const label = `${date}。押すと${own ? '今日の自分の写真を見る' : '今日を撮る'}`;
    const pressDay = () => { fx.tap(); if (own) setOwnOpen(true); else nav.openLink(); };
    return (
    <LookProvider value={look}>
    <View style={{ flex: 1, backgroundColor: look.bg, paddingTop: insets.top }}>
      {on === 'back' && <NeonWall />}
      {/* ヘッダー: 大きな日付が上に隠れたら、まん中に小さな日付が出る */}
      <View style={s.header}>
        <Animated.View pointerEvents="none" style={[s.miniWrap, { opacity: past }]}><Text style={[s.mini, { color: look.ink }]}>{shortDate(0)}</Text></Animated.View>
        <View style={{ flex: 1 }}><Logo /></View>
        <Pressable style={s.icon} onPress={() => { fx.tap(); nav.open({ kind: 'addFriend' }); }} accessibilityRole="button" accessibilityLabel="友達を追加">
          <Svg width={24} height={24} viewBox="0 0 24 24"><AddFriendGlyph color={look.ink} /></Svg>
        </Pressable>
        <Pressable style={s.icon} onPress={() => { fx.tap(); st.setNotifSeen(true); nav.open({ kind: 'notifs' }); }} accessibilityRole="button" accessibilityLabel="お知らせ">
          <Svg width={24} height={24} viewBox="0 0 24 24"><BellGlyph color={look.ink} /></Svg>
          {!st.notifSeen && <View style={s.dot} />}
        </Pressable>
      </View>

      <Animated.View pointerEvents="none" style={{ position: 'absolute', top: insets.top + 58, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center',
        opacity: pull.interpolate({ inputRange: [0, 24, PULL], outputRange: [0, 0.6, 1], extrapolate: 'clamp' }) }}>
        {ring(-1, look.ink)}{ring(1, look.ink)}
      </Animated.View>
      <Animated.View style={{ flex: 1, transform: [{ translateY: pull }] }}>
        <ScrollView ref={lists[on]} style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 66 }} scrollEventThrottle={16}
          onScroll={(e) => { scrollY.current = e.nativeEvent.contentOffset.y; scroll.setValue(scrollY.current); }}>
          {on === 'back' && <SeasonArt top={46} />}
          <View style={{ paddingHorizontal: 20, paddingTop: 14 }}>
            {on === 'back' ? <NeonNumber day={t.getDate()} photo={ownBack ?? own} onPress={pressDay} label={label} />
              : <DayNumber day={t.getDate()} photo={own} hold={covered} onPress={pressDay} label={label} />}
            {/* 日付の下: 曜日と、誕生日の人（今日・明日・明後日だけ）。押すと寄せ書きのストーリー */}
            <View style={{ paddingTop: 20, paddingBottom: look.neon?.season.tops ? 38 : 22 }}>
              <View style={s.row}>
                <Text style={[b, { flex: 1 }]}>{t.getMonth() + 1}月 {WD[t.getDay()]}曜日</Text>
                {canFlip && (
                  <Pressable onPress={() => { fx.tap(); flip.current?.flip(); }} hitSlop={12} accessibilityRole="button" accessibilityLabel={on === 'front' ? '裏返して、内カメの写真を見る' : '表に戻して、外カメの写真を見る'}>
                    <Text style={b}>{on === 'front' ? '裏を見る' : '表に戻す'}</Text>
                  </Pressable>
                )}
              </View>
              {stars.length > 0 && (
                <BirthdayRow names={st.names(stars.map((f) => f.id))} when="今日" action="寄せ書き" onPress={() => setStory(0)} />
              )}
              {soon.map((f) => (
                <BirthdayRow key={f.id} names={f.name} when={daysUntil(f.month, f.day) === 1 ? '明日' : '明後日'} action="予約" onPress={() => setStory(people.indexOf(f))} />
              ))}
            </View>
          </View>
          {posts.map((p) => <PostCard key={p.id} post={p} photo={on === 'back' ? p.back ?? p.photo : p.photo} hint={p.id === hintId} />)}
          {!posts.length && (
            <View style={{ paddingHorizontal: 20, paddingTop: 18, gap: 6 }}>
              <Text style={[s.title, { color: look.ink }]}>まだ、まっさら</Text>
              <Text style={[s.body, { color: look.muted }]}>会った人とリンクして撮ると、今日の写真がここに並びます</Text>
            </View>
          )}
        </ScrollView>
      </Animated.View>
      {on === 'back' && <SeasonFall on={side === 'back' && !covered} />}
    </View>
    </LookProvider>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: side === 'back' ? neonLook.bg : C.bg, paddingBottom: BAR + Math.max(insets.bottom, 10) }} {...pr.panHandlers}>
      <FlipPage ref={flip} side={side} enabled={canFlip} nudge={!knows && !covered} front={page('front')} back={page('back')} backColor={neonLook.bg}
        onSide={(x) => { setTurned(x); if (!knows) { localStorage.setItem('linx.flipped', '1'); setKnows(true); } }}
        onStart={() => lists[side === 'front' ? 'back' : 'front'].current?.scrollTo({ y: scrollY.current, animated: false })} />

      <BirthdayStory people={story?.list ?? people} start={story ? story.i : null} onClose={() => setStoryState(null)} />
      <Sheet open={ownOpen && !!own} onClose={() => setOwnOpen(false)}>
        <SheetTitle>{mine?.title || 'きょうの投稿'}</SheetTitle>
        {own && <Together photo={side === 'back' ? ownBack ?? own : own} style={{ width: '88%', alignSelf: 'center', borderRadius: 14 }} />}
        <Button size="lg" onPress={() => setOwnOpen(false)}><UIText>とじる</UIText></Button>
      </Sheet>
    </View>
  );
}

function BirthdayRow({ names, when, action, onPress }: { names: string; when: string; action: string; onPress: () => void }) {
  const { ink, muted } = useLook();
  const b = [s.b, { color: ink }];
  return (
    <Pressable style={({ pressed }) => [s.row, pressed && { opacity: 0.6 }]} onPress={onPress} hitSlop={{ left: 20, right: 20 }} accessibilityRole="button"
      accessibilityLabel={`${when}は${names}の誕生日。押すと寄せ書きを${action === '予約' ? '予約' : '送れます'}`}>
      <Text style={[b, { flexShrink: 1 }]} numberOfLines={1}>{names}</Text>
      <Text style={[s.sub, { flex: 1, color: muted }]}>{when}が誕生日</Text>
      <Text style={b}>{action}</Text>
    </Pressable>
  );
}

const isMine = (p: Post) => p.from === 'me' || p.with.includes('me');

/** photo は今見えている面の写真（裏なら内カメ） */
function PostCard({ post, photo, hint }: { post: Post; photo: Photo; hint: boolean }) {
  const st = useStore();
  const nav = useNav();
  const look = useLook();
  const sub = [s.sub, { color: look.muted }];
  const u = st.friend(post.from);
  const own = isMine(post);
  const [size, setSize] = useState({ w: 393, h: 300 });

  // 投げたマーク: 右下のボタンから上の写真のまん中まで、回りながら大きくなって飛び、着いたら輪郭がはじけて消える
  const [flying, setFlying] = useState<Shape | null>(null);
  const [from, setFrom] = useState(0);
  const fly = useRef(new Animated.Value(0)).current;
  const burst = useRef(new Animated.Value(0)).current;
  const toss = (pulled: number) => {
    const shape = st.aim;
    setFrom(pulled);
    setFlying(shape);
    fly.setValue(0);
    burst.setValue(0);
    fx.tap();
    Animated.timing(fly, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(() => {
      const prev = st.react(post.id, shape);
      const L = SHAPE_LABEL[shape];
      st.setAimTaught(true);
      fx.pop();
      chime(1);
      st.show(prev ? `${L}を送り直しました（前の${SHAPE_LABEL[prev]}は消えました）` : `${st.names([post.from, ...post.with])}に${L}を送った！`);
      Animated.timing(burst, { toValue: 1, duration: 520, useNativeDriver: true }).start(() => setFlying(null));
    });
  };

  return (
    <View style={{ marginBottom: 34 }}>
      <Animated.View style={{ width: '100%', overflow: look.neon ? 'visible' : 'hidden',
        transform: [{ scale: burst.interpolate({ inputRange: [0, 0.2, 0.6, 1], outputRange: [1, 0.96, 1.01, 1] }) }] }}
        onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
        {look.neon ? <NeonTogether photo={photo} /> : <Together photo={photo} />}
      </Animated.View>
      <View style={{ paddingTop: 14, paddingLeft: 20, paddingRight: own ? 20 : 76 }}>
        <Pressable onPress={() => { if (u && u.id !== 'me') { fx.tap(); nav.open({ kind: 'profile', id: u.id }); } }} accessibilityLabel={`${u?.name ?? ''}のプロフィール`}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text style={[sub, { flexShrink: 1 }]} numberOfLines={1}>{st.names([post.from, ...post.with])}</Text>
          {post.remote && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><RemoteMark size={12} color={look.ink} ink={look.ink} /><Text style={sub}>とおくから</Text></View>}
          <Text style={sub}>{agoText(post.minutesAgo)}</Text>
        </Pressable>
        <Text style={[s.title, { color: look.ink }, look.neon && [s.glow, { textShadowColor: look.neon.season.left }]]}>{post.title || 'きょうの投稿'}</Text>
        {post.text ? <Text style={[s.body, { color: look.ink }]}>{post.text}</Text> : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 8 }}>
          <ReactionChain post={post} />
          <Comments post={post} />
          {own && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, marginLeft: 'auto' }}>
              <DeletePost id={post.id} color={look.muted} />
              <Pressable onPress={() => { fx.tap(); st.setShareId(post.id); }} hitSlop={10} accessibilityRole="button" accessibilityLabel="シェア">
                <Text style={[s.b, { color: look.ink }]}>シェア</Text>
              </Pressable>
            </View>
          )}
        </View>
        {!own && <AimButton post={post} hint={hint} onThrow={toss} style={{ position: 'absolute', right: 10, top: 14 }} />}
      </View>
      {flying && (
        <Animated.View pointerEvents="none" style={{ position: 'absolute', left: size.w / 2 - 60, top: size.h / 2 - 60, width: 120, height: 120,
          opacity: burst.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1, 0] }),
          transform: [
            { translateX: fly.interpolate({ inputRange: [0, 1], outputRange: [size.w / 2 - 10 - AIM_SIZE / 2, 0] }) },
            { translateY: fly.interpolate({ inputRange: [0, 1], outputRange: [size.h / 2 + 14 + AIM_SIZE / 2 + from, 0] }) },
            { scale: Animated.add(fly.interpolate({ inputRange: [0, 1], outputRange: [0.28, 1] }), burst.interpolate({ inputRange: [0, 1], outputRange: [0, 0.5] })) },
            { rotate: fly.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) },
          ] }}>
          {/* 白い写真の上でも見えるように、黒いふちを後ろに敷く */}
          <View style={{ position: 'absolute', opacity: 0.35 }}><ShapeIcon shape={flying} size={120} color="#000" stroke={9} fill /></View>
          <View style={{ margin: 5 }}><ShapeIcon shape={flying} size={110} color="#fff" stroke={6} fill /></View>
        </Animated.View>
      )}
    </View>
  );
}

/** 届いたハートと星の鎖。誰が送ったかは投稿した本人（一緒に撮った人）だけが押して見られる */
function ReactionChain({ post }: { post: Post }) {
  const st = useStore();
  const [open, setOpen] = useState(false);
  const look = useLook();
  const owner = post.from === 'me' || post.with.includes('me');
  const rs = post.reactions.slice(-8);
  const name = (id: string) => (id === 'me' ? 'あなた' : st.friend(id)?.name ?? '');
  const chain = (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      {rs.length ? rs.map((r, i) => {
        // 本人以外には色で誰か分からないよう、同じ色で出す（自分のだけ塗りつぶし）
        const c = owner ? st.friend(r.who)?.color ?? look.accent : look.ink;
        const icon = <ShapeIcon shape={r.shape} size={17} color={c} stroke={11} fill={r.who === 'me'} />;
        return r.who === 'me' && !owner ? (
          <Pressable key={i} style={{ marginRight: -3 }} onPress={() => { fx.tap(); st.cancelReaction(post.id); st.show(`${SHAPE_LABEL[r.shape]}を取り消しました`); }}
            accessibilityLabel={`自分の${SHAPE_LABEL[r.shape]}を取り消す`}>{icon}</Pressable>
        ) : <View key={i} style={{ marginRight: -3 }}>{icon}</View>;
      }) : <ShapeIcon shape="heart" size={17} color={look.muted} stroke={11} />}
      <Text style={{ color: look.ink, fontSize: 13, marginLeft: 8 }}>{post.reactions.length}</Text>
      {owner && post.reactions.length > 0 && <Sub style={{ marginLeft: 8, color: look.muted }}>だれから？ ›</Sub>}
    </View>
  );
  if (!owner) return chain;
  return (
    <>
      <Pressable onPress={() => { if (post.reactions.length) { fx.tap(); setOpen(true); } }} accessibilityLabel="反応した人を見る">{chain}</Pressable>
      <Sheet open={open} onClose={() => setOpen(false)}>
        <SheetTitle>届いた反応</SheetTitle>
        <Sub>これはあなた（投稿した人）にだけ見えています</Sub>
        <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ gap: 12 }}>
          {post.reactions.map((r, i) => {
            const f = st.friend(r.who);
            return (
              <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                {f && <Avatar f={f} size={34} />}
                <Text style={{ color: C.ink, fontWeight: '800', flex: 1 }}>{name(r.who)}</Text>
                <ShapeIcon shape={r.shape} size={22} color={f?.color ?? C.accent} stroke={12} fill />
              </View>
            );
          })}
        </ScrollView>
      </Sheet>
    </>
  );
}

/** コメント: 件数だけ見せて、押すと下から全部＋書く欄 */
function Comments({ post }: { post: Post }) {
  const st = useStore();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const { muted } = useLook();
  const cs = post.comments || [];
  const who = (id: string) => (id === 'me' ? 'あなた' : st.friend(id)?.name ?? '');
  const send = () => {
    const t = text.trim();
    if (!t) return;
    fx.tap();
    st.addComment(post.id, t);
    setText('');
  };
  return (
    <>
      <Pressable onPress={() => { fx.tap(); setOpen(true); }} hitSlop={10} accessibilityLabel={`コメント${cs.length}件を見る・書く`}>
        <Text style={[s.sub, { color: muted }]}>コメント{cs.length || ''}</Text>
      </Pressable>
      <Sheet open={open} onClose={() => setOpen(false)}>
        <SheetTitle>コメント</SheetTitle>
        <ScrollView style={{ maxHeight: 320 }} contentContainerStyle={{ gap: 12 }}>
          {cs.length ? cs.map((c) => {
            const f = st.friend(c.who);
            return (
              <View key={c.id} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
                {f ? <Avatar f={f} size={30} /> : <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: C.accent }} />}
                <Text style={{ color: C.ink, flex: 1, lineHeight: 20 }}><Text style={{ fontWeight: '800' }}>{who(c.who)}</Text>  {c.text}</Text>
              </View>
            );
          }) : <Sub>まだコメントはありません</Sub>}
        </ScrollView>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <Input value={text} onChangeText={setText} placeholder="コメントを書く…" className="flex-1 rounded-full" maxLength={120}
            onSubmitEditing={send} returnKeyType="send" />
          <Button onPress={send} disabled={!text.trim()}><UIText>送る</UIText></Button>
        </View>
      </Sheet>
    </>
  );
}

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', height: 46, paddingLeft: 20, paddingRight: 10, zIndex: 2 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 9, right: 9, width: 9, height: 9, borderRadius: 5, backgroundColor: '#ff4d5e' },
  miniWrap: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  mini: { color: C.ink, fontSize: 18, fontWeight: '700', letterSpacing: -0.4, fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 32 },
  b: { color: C.ink, fontSize: 15, fontWeight: '700' },
  sub: { color: C.muted, fontSize: 13 },
  title: { color: C.ink, fontSize: 26, lineHeight: 35, fontWeight: '700', letterSpacing: -0.5 },
  glow: { textShadowRadius: 14, textShadowOffset: { width: 0, height: 0 } },
  body: { color: C.ink, fontSize: 15, lineHeight: 24 },
});
