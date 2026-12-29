import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, PanResponder, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg from 'react-native-svg';
import { photosWith, useStore } from '../store';
import { C } from '../theme';
import { fx } from '../fx';
import { agoText, daysUntil, Friend, Photo, Post, Wish, onToday, shortDate, today } from '../data';
import { Avatar, Logo, Sub, Together } from '../components/ui';
import { BirthButton, BirthReact, birthOf, useBirthHidden } from '../components/BirthReact';
import { DayNumber } from '../components/DayNumber';
import { FlipHandle, FlipPage, Side } from '../components/FlipPage';
import { DeletePost } from '../components/DeletePost';
import { AddFriendGlyph, BellGlyph } from '../components/IconBtn';
import { NeonNumber, NeonTogether, NeonWall, SeasonArt, SeasonFall } from '../components/Neon';
import { BIRTHDAY, seasonOf } from '../seasons';
import { LookProvider, PAPER, useLook, useNeonLook } from '../look';
import { useNav } from '../nav';
import { Button } from '../components/nativecn/Button';
import { Input } from '../components/nativecn/Input';
import { Text as UIText } from '../components/nativecn/Text';
import { Sheet, SheetTitle } from '../components/nativecn/Sheet';
import { BirthdayNumber } from '../components/BirthdayNumber';
import { micGranted, useBlow } from '../blow';
import { BirthdayStory, GiftStory } from './BirthdayStory';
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
  const [side, setSide] = useState<Side>('front');
  // 誕生日の日は、表の数字が風船（割るとストーリー）、裏の数字がろうそく（寄せ書きを書いた人の数だけ火がつく）になる
  const born = st.friends.filter((f) => daysUntil(f.month, f.day) === 0);
  const mineToday = !!st.me.month && daysUntil(st.me.month, st.me.day) === 0;
  const party = mineToday || born.length > 0;
  const writers = [...new Set((mineToday ? ['me'] : born.map((f) => f.id)).flatMap((id) => (st.wishes[id] || []).map((w) => w.from)))];
  const [gifts, setGifts] = useState(false);
  const popped = () => {
    if (!mineToday) { setStoryState({ list: born, i: Math.max(0, born.findIndex((f) => !wrote(f.id))) }); return; }
    if (st.wishes.me?.length) setGifts(true); else st.show('友達から寄せ書きが届くと、風船の中に入ります');
  };
  // ろうそくを消せるのは本人だけ。消したことは、その日の間スマホに覚えておく
  const stamp = `${t.getFullYear()}.${t.getMonth() + 1}.${t.getDate()}`;
  const [out, setOutState] = useState(() => localStorage.getItem('linx.blown') === stamp);
  const setOut = (v: boolean) => { fx.pop(); setOutState(v); setWind(0); if (v) localStorage.setItem('linx.blown', stamp); else localStorage.removeItem('linx.blown'); };
  const [mic, setMic] = useState(false);
  const [wind, setWind] = useState(0);
  const front = covered || !!story || gifts;
  const canBlow = mineToday && side === 'back' && !front && !out && writers.length > 0;
  useEffect(() => { if (canBlow) micGranted().then((ok) => { if (ok) setMic(true); }).catch(() => {}); else { setMic(false); setWind(0); } }, [canBlow]);
  useBlow(canBlow && mic, { onWind: setWind, onBlown: () => setOut(true), onFail: () => { setMic(false); st.show('マイクが使えないので、ろうそくを押して消してください'); } });
  const setStory = (i: number) => { fx.tap(); setStoryState({ list: people, i }); };

  // 昼12時までは、昨日の写真も今日の写真の下に続く
  const posts = st.posts.filter(onToday);
  // 日付に入れるのは、自分が今日いちばん新しく撮った写真（一緒に撮った写真の1枚目が自分の分）
  const mine = posts.find((p) => p.from === 'me' && p.dayOffset === 0);
  const own = mine && (mine.photo.kind === 'composite' ? mine.photo.parts[0] : mine.photo);
  // 裏はいつでも見られる。内カメで撮っていない写真は、裏でも外カメの写真を出す
  const neonLook = useNeonLook(side === 'back', party ? BIRTHDAY : seasonOf(t));
  useEffect(() => { onNeon(side === 'back'); return () => onNeon(false); }, [side, onNeon]);
  const ownBack = mine?.back && (mine.back.kind === 'composite' ? mine.back.parts[0] : mine.back);
  // 風船に映すのは、いっしょに撮った新しい写真（なければその人の写真、それもなければ色）
  const star = mineToday ? undefined : born[0];
  const shine: Photo[] = !party ? [] : star ? [...photosWith(st, star.id).slice(0, 1).map((x) => x.photo!), ...(star.photo ? [{ kind: 'uri', uri: star.photo } as Photo] : [])]
    : [...(st.wishes.me ?? []).flatMap((w) => (w.photo ? [w.photo] : [])).slice(0, 1), ...(st.me.photo ? [{ kind: 'uri', uri: st.me.photo } as Photo] : [])];
  const flip = useRef<FlipHandle>(null);
  const [knows, setKnows] = useState(() => localStorage.getItem('linx.flipped') === '1'); // 1回でも裏返したことがある
  const lists = { front: useRef<React.ComponentRef<typeof ScrollView>>(null), back: useRef<React.ComponentRef<typeof ScrollView>>(null) };
  const [ownOpen, setOwnOpen] = useState(false);
  // 使い方は、まだ1回も送っていない時に、最初の「友達の投稿」だけに出す
  const hintId = st.birthTaught ? undefined : posts.find((p) => !isMine(p))?.id;

  // 引っぱって更新: 下に引くと2つの輪が開き、離すとカチッとはまって更新（振動と、水滴の音）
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
          fx.refresh();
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
            {party ? (
              <BirthdayNumber kind={on === 'back' ? 'candle' : 'balloon'} day={t.getDate()} photos={shine} color={born[0]?.color ?? st.me.color} lit={writers.length} out={mineToday && out} wind={wind}
                active={on === side && !front}
                label={on === 'front' ? `${date}。誕生日の風船。押すと割れて、${mineToday ? '届いた寄せ書き' : 'お祝いのストーリー'}が出ます` : `${date}。${writers.length}人が火をつけたろうそく。押すと${mineToday ? (out ? 'もう一度つきます' : '消えます') : '寄せ書きを書けます'}`}
                onPress={on === 'front' || !mineToday ? popped : () => { if (writers.length) setOut(!out); }}>
                {on === 'back' ? <NeonNumber day={t.getDate()} onPress={() => {}} label="" /> : <DayNumber day={t.getDate()} hold={false} onPress={() => {}} label="" />}
              </BirthdayNumber>
            ) : on === 'back' ? <NeonNumber day={t.getDate()} photo={ownBack ?? own} onPress={pressDay} label={label} />
              : <DayNumber day={t.getDate()} photo={own} hold={covered} onPress={pressDay} label={label} />}
            {/* 日付の下: 曜日と、誕生日の人（今日・明日・明後日だけ）。押すと寄せ書きのストーリー */}
            <View style={{ paddingTop: 20, paddingBottom: look.neon?.season.tops ? 38 : 22 }}>
              <View style={s.row}>
                <Text style={[b, { flex: 1 }]}>{t.getMonth() + 1}月 {WD[t.getDay()]}曜日</Text>
                <Pressable onPress={() => { fx.tap(); flip.current?.flip(); }} hitSlop={12} accessibilityRole="button" accessibilityLabel={on === 'front' ? '裏返して、秘密基地を見る' : '表に戻す'}>
                  <Text style={b}>{on === 'front' ? '裏を見る' : '表に戻す'}</Text>
                </Pressable>
              </View>
              {mineToday && (
                <BirthdayRow names="あなた" note={on === 'front' ? '今日が誕生日。風船を割ってみて' : out ? '寄せ書きがひらきました' : mic ? '画面に息を吹きかけて' : `${writers.length}人が火をつけた`}
                  action={!writers.length ? '' : on === 'front' ? '割る' : out ? 'もう一度' : mic ? '' : '息で消す'}
                  onPress={() => { if (on === 'front') popped(); else if (out) setOut(false); else if (writers.length) { fx.tap(); setMic(true); } }} />
              )}
              {on === 'back' && !mineToday && born.length > 0 ? (
                <BirthdayRow names={st.names(born.map((f) => f.id))} note={writers.length ? `${writers.length}人が火をつけた` : '今日が誕生日'} action={stars.length ? '火をつける' : ''} onPress={popped} />
              ) : stars.length > 0 && (
                <BirthdayRow names={st.names(stars.map((f) => f.id))} note="今日が誕生日" action="寄せ書き" onPress={() => setStory(0)} />
              )}
              {soon.map((f) => (
                <BirthdayRow key={f.id} names={f.name} note={`${daysUntil(f.month, f.day) === 1 ? '明日' : '明後日'}が誕生日`} action="予約" onPress={() => setStory(people.indexOf(f))} />
              ))}
              {on === 'back' && mineToday && out && <Opened wishes={st.wishes.me ?? []} />}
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
      <FlipPage ref={flip} side={side} enabled nudge={!knows && !covered} front={page('front')} back={page('back')} backColor={neonLook.bg}
        onSide={(x) => { setSide(x); if (!knows) { localStorage.setItem('linx.flipped', '1'); setKnows(true); } }}
        onStart={() => lists[side === 'front' ? 'back' : 'front'].current?.scrollTo({ y: scrollY.current, animated: false })} />

      <BirthdayStory people={story?.list ?? people} start={story ? story.i : null} onClose={() => setStoryState(null)} />
      <GiftStory open={gifts} onClose={() => setGifts(false)} />
      <Sheet open={ownOpen && !!own} onClose={() => setOwnOpen(false)}>
        <SheetTitle>{mine?.title || 'きょうの投稿'}</SheetTitle>
        {own && <Together photo={side === 'back' ? ownBack ?? own : own} style={{ width: '88%', alignSelf: 'center', borderRadius: 14 }} />}
        <Button size="lg" onPress={() => setOwnOpen(false)}><UIText>とじる</UIText></Button>
      </Sheet>
    </View>
  );
}

/** ろうそくを消すとひらく、みんなの寄せ書き。煙が上がってから、1つずつ出る */
function Opened({ wishes }: { wishes: Wish[] }) {
  const st = useStore();
  const { ink, muted } = useLook();
  const show = useRef(new Animated.Value(0)).current;
  useEffect(() => { const a = Animated.timing(show, { toValue: 1, duration: 1800, delay: 1100, useNativeDriver: true }); a.start(); return () => a.stop(); }, [show]);
  return (
    <View style={{ gap: 14, paddingTop: 16 }}>
      {wishes.map((w, i) => {
        const from = (i / wishes.length) * 0.6;
        return (
          <Animated.View key={w.id} style={{ opacity: show.interpolate({ inputRange: [from, from + 0.4], outputRange: [0, 1], extrapolate: 'clamp' }), transform: [{ translateY: show.interpolate({ inputRange: [from, from + 0.4], outputRange: [12, 0], extrapolate: 'clamp' }) }] }}>
            <Text style={[s.sub, { color: muted }]}>{st.friend(w.from)?.name}</Text>
            <Text style={[s.b, { color: ink, fontSize: 17, lineHeight: 25 }]}>{w.text} {w.stamp}</Text>
          </Animated.View>
        );
      })}
    </View>
  );
}

function BirthdayRow({ names, note, action, onPress }: { names: string; note: string; action: string; onPress: () => void }) {
  const { ink, muted } = useLook();
  const b = [s.b, { color: ink }];
  return (
    <Pressable style={({ pressed }) => [s.row, pressed && { opacity: 0.6 }]} onPress={onPress} hitSlop={{ left: 20, right: 20 }} accessibilityRole="button"
      accessibilityLabel={`${names}。${note}。${action}`}>
      <Text style={[b, { flexShrink: 1 }]} numberOfLines={1}>{names}</Text>
      <Text style={[s.sub, { flex: 1, color: muted }]}>{note}</Text>
      {action ? <Text style={b}>{action}</Text> : null}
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
  const [hidden, toggleHidden] = useBirthHidden(post.id);
  const canHide = own && !look.neon && post.reactions.some((r) => r.who !== 'me');
  return (
    <View style={{ marginBottom: 34 }}>
      {/* 誕生日の数字は表の写真だけにつける（裏は並びも写真も違うので、場所が合わない） */}
      {look.neon ? <NeonTogether photo={photo} onLocked={() => { fx.tap(); nav.openLink(); }} /> : <BirthReact post={post} own={own} hidden={own && hidden}><Together photo={photo} /></BirthReact>}
      <View style={{ paddingTop: 14, paddingLeft: 20, paddingRight: own || look.neon ? 20 : 96 }}>
        <Pressable onPress={() => { if (u && u.id !== 'me') { fx.tap(); nav.open({ kind: 'profile', id: u.id }); } }} accessibilityLabel={`${u?.name ?? ''}のプロフィール`}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginRight: canHide ? 80 : 0 }}>
          <Text style={[sub, { flexShrink: 1 }]} numberOfLines={1}>{st.names([post.from, ...post.with])}</Text>
          {post.remote && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><RemoteMark size={12} color={look.ink} ink={look.ink} /><Text style={sub}>とおくから</Text></View>}
          <Text style={sub}>{agoText(post.minutesAgo)}</Text>
        </Pressable>
        <Text style={[s.title, { color: look.ink }, look.neon && [s.glow, { textShadowColor: look.neon.season.left }]]}>{post.title || 'きょうの投稿'}</Text>
        {post.text ? <Text style={[s.body, { color: look.ink }]}>{post.text}</Text> : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 8 }}>
          {own && <Arrived post={post} />}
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
        {hint && !look.neon && <Text style={[sub, { marginTop: 10 }]}>写真の好きな所を押すと、自分の誕生日を送れます</Text>}
        {canHide && (
          <Pressable onPress={() => { fx.tap(); toggleHidden(); }} hitSlop={12} style={{ position: 'absolute', right: 20, top: 14 }} accessibilityRole="switch"
            accessibilityState={{ checked: !hidden }} accessibilityLabel="写真の上に誕生日の数字を表示">
            <Text style={sub}>{hidden ? '数字を表示' : '数字を隠す'}</Text>
          </Pressable>
        )}
        {!own && !look.neon && <BirthButton post={post} style={{ position: 'absolute', right: 14, top: 14 }} />}
      </View>
    </View>
  );
}

/** 届いた誕生日。見えるのは写っている人だけ */
function Arrived({ post }: { post: Post }) {
  const st = useStore();
  const [open, setOpen] = useState(false);
  const look = useLook();
  const rs = post.reactions.filter((r) => r.who !== 'me');
  if (!rs.length) return null;
  return (
    <>
      <Pressable onPress={() => { fx.tap(); setOpen(true); }} hitSlop={10} accessibilityRole="button" accessibilityLabel={`${rs.length}人から誕生日が届いています。だれからか見る`}>
        <Text style={[s.b, { color: look.ink }]}>{rs.length}人から届いた</Text>
      </Pressable>
      <Sheet open={open} onClose={() => setOpen(false)}>
        <SheetTitle>届いた誕生日</SheetTitle>
        <Sub>写っている人にだけ見えています</Sub>
        <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ gap: 12 }}>
          {rs.map((r) => {
            const f = st.friend(r.who);
            const b = birthOf(r, f);
            return (
              <View key={r.who} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                {f && <Avatar f={f} size={34} />}
                <Text style={{ color: C.ink, fontWeight: '800', flex: 1 }}>{f?.name ?? ''}</Text>
                {b && <Text style={s.mini}>{b.month}.{b.day}</Text>}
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
