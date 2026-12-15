import { RemoteMark } from './RemoteLink';
import { LinkAvatar } from '../components/LinkAvatar';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, PanResponder, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Measurable, useStore } from '../store';
import { C, card } from '../theme';
import { chime, fx } from '../fx';
import { agoText, daysUntil, Friend, ME, Post, Shape, SHAPE_LABEL, shortDate } from '../data';
import { Avatar, AvatarPile, Logo, PhotoView, ShapeIcon, Sub } from '../components/ui';
import { PostButton, useNav } from '../nav';
import { Button } from '../components/nativecn/Button';
import { Card } from '../components/nativecn/Card';
import { Input } from '../components/nativecn/Input';
import { Text as UIText } from '../components/nativecn/Text';
import { BirthdayStory } from './BirthdayStory';
import { Badge } from '../components/nativecn/Badge';
import { Sheet, SheetTitle } from '../components/nativecn/Sheet';
import { AddFriendGlyph, BellGlyph, IconBtn } from '../components/IconBtn';

export default function TodayScreen() {
  const st = useStore();
  const nav = useNav();
  const insets = useSafeAreaInsets();
  // 寄せ書きを送った人は上から消す（その人のページで見られる）
  const wrote = (id: string) => (st.wishes[id] || []).some((w) => w.from === 'me');
  const stars = st.friends.filter((f) => daysUntil(f.month, f.day) === 0 && !wrote(f.id));
  const soon = st.friends
    .filter((f) => { const n = daysUntil(f.month, f.day); return n > 0 && n <= 2 && !wrote(f.id); })
    .sort((a, b) => daysUntil(a.month, a.day) - daysUntil(b.month, b.day));

  // 画面でいちばん大きく見えている投稿を、＋の上のマークで送る先にする
  const lay = useRef<Record<string, { y: number; h: number }>>({});
  const scrollY = useRef(0), viewH = useRef(800);
  const { setTarget, target } = st;
  const pick = useCallback(() => {
    const top = scrollY.current + 64, bottom = scrollY.current + viewH.current - 110;
    let best: string | null = null, area = 0;
    for (const [id, r] of Object.entries(lay.current)) {
      const a = Math.min(bottom, r.y + r.h) - Math.max(top, r.y);
      if (a > area) { area = a; best = id; }
    }
    // 画面の半分以上を占めている投稿だけが反応の的になる（なければ的なし＝投げるマークも出ない）
    if (area < (bottom - top) * 0.5) best = null;
    if (best !== target) setTarget(best);
  }, [setTarget, target]);
  useEffect(() => () => setTarget(null), [setTarget]);
  const people = [...stars, ...soon];
  // 開いた時点の並びを覚えておく（送って上から消えても、ストーリーの途中で順番がずれないように）
  const [story, setStoryState] = useState<{ list: typeof people; i: number } | null>(null);
  const setStory = (i: number) => setStoryState({ list: people, i });

  // 引っぱって更新: 下に引くと2つの輪が開き、離すとカチッとはまって更新（リンクの瞬間と同じ振動と音を小さく）
  const pull = useRef(new Animated.Value(0)).current;
  const open = useRef(new Animated.Value(0)).current;
  const busy = useRef(false);
  const PULL = 70;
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
          st.show('きょうを更新しました');
          setTimeout(back, 450);
        });
      },
      onPanResponderTerminate: () => { open.setValue(0); back(); },
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <View style={{ flex: 1 }} {...pr.panHandlers}>
    <Animated.View pointerEvents="none" style={{ position: 'absolute', top: insets.top + 6, left: 0, right: 0, alignItems: 'center',
      opacity: pull.interpolate({ inputRange: [0, 24, PULL], outputRange: [0, 0.6, 1], extrapolate: 'clamp' }) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', height: 40 }}>
        <Animated.View style={{ width: 30, height: 30, borderRadius: 15, borderWidth: 5, borderColor: C.ink,
          transform: [{ translateX: open.interpolate({ inputRange: [0, 1], outputRange: [5, -14] }) }, { rotate: open.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-30deg'] }) }] }} />
        <Animated.View style={{ width: 30, height: 30, borderRadius: 15, borderWidth: 5, borderColor: C.accent,
          transform: [{ translateX: open.interpolate({ inputRange: [0, 1], outputRange: [-5, 14] }) }, { rotate: open.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '30deg'] }) }] }} />
      </View>
    </Animated.View>
    <Animated.View style={{ flex: 1, transform: [{ translateY: pull }] }}>
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: 170, paddingHorizontal: 16, gap: 18 }}
      scrollEventThrottle={32}
      onScroll={(e) => { scrollY.current = e.nativeEvent.contentOffset.y; pick(); }}
      onLayout={(e) => { viewH.current = e.nativeEvent.layout.height; pick(); }}>
      {/* ヘッダー: 左に友達追加、真ん中にロゴ、右にお知らせ */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <IconBtn label="友達を追加" onPress={() => nav.open({ kind: 'addFriend' })}><AddFriendGlyph /></IconBtn>
        <Logo />
        <IconBtn label="お知らせ" dot={!st.notifSeen} onPress={() => { st.setNotifSeen(true); nav.open({ kind: 'notifs' }); }}><BellGlyph /></IconBtn>
      </View>

      {/* 誕生日の人がいる日だけ出すカード（今日・明日・明後日）。押すと寄せ書きのストーリー */}
      {stars.length > 0 && (() => {
        const wishes = stars.reduce((t, f) => t + (st.wishes[f.id]?.length ?? 0), 0);
        const allDone = stars.every((f) => (st.wishes[f.id] || []).some((w) => w.from === 'me'));
        return (
          <Pressable onPress={() => { fx.tap(); setStory(0); }} className="gap-3 rounded-[22px] border border-gold/40 bg-gold/10 p-4 active:opacity-80"
            accessibilityLabel={`今日は${st.names(stars.map((f) => f.id))}の誕生日。押すと寄せ書きを送れます`}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View><Text style={{ position: 'absolute', top: -14, left: 8, zIndex: 2, fontSize: 16 }}>👑</Text><AvatarPile fs={stars} size={46} /></View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: C.gold, fontSize: 12, fontWeight: '800' }}>今日が誕生日 🎂</Text>
                <Text style={{ color: C.ink, fontSize: 17, fontWeight: '800' }}>{st.names(stars.map((f) => f.id))}</Text>
                <Sub>{wishes ? `${wishes}人がお祝い中` : 'まだお祝いが少なめです'}</Sub>
              </View>
            </View>
            <Button variant={allDone ? 'outline' : 'default'} className={allDone ? '' : 'bg-gold'} onPress={() => { fx.tap(); setStory(0); }}>
              <UIText className={allDone ? '' : 'text-black'}>{allDone ? '✓ 寄せ書きを送りました' : '寄せ書きを送る'}</UIText>
            </Button>
          </Pressable>
        );
      })()}
      {soon.length > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {soon.map((f) => {
            const n = daysUntil(f.month, f.day), k = people.indexOf(f);
            const wrote = (st.wishes[f.id] || []).some((w) => w.from === 'me');
            return (
              <Pressable key={f.id} onPress={() => { fx.tap(); setStory(k); }} className="flex-row items-center gap-2 rounded-full border border-border bg-card py-1.5 pl-1.5 pr-3.5 active:opacity-80"
                accessibilityLabel={`${n === 1 ? '明日' : '明後日'}は${f.name}さんの誕生日。押すと寄せ書きを予約できます`}>
                <Avatar f={f} size={28} />
                <UIText className="text-sm font-bold">{n === 1 ? '明日' : '明後日'}は{f.name}の誕生日</UIText>
                <UIText className="text-xs text-muted-foreground">{wrote ? '✓ 予約済み' : '寄せ書きを予約'}</UIText>
              </Pressable>
            );
          })}
        </View>
      )}

      {/* まだ今日1回も撮っていない日だけ出す。撮ったら消える（2回目以降は下の＋から） */}
      {!st.postedToday && (
        <>
          <Text style={s.h}>きょうの投稿</Text>
          <Pressable onPress={nav.openLink} className="flex-row items-center gap-3 rounded-[22px] border border-border bg-card p-4">
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={{ color: C.ink, fontSize: 17, fontWeight: '800' }}>今日会った人とリンクして撮る</Text>
              <Sub>スマホを重ねて振ると、みんなで同時に撮れます</Sub>
            </View>
            <PostButton onPress={nav.openLink} small />
          </Pressable>
        </>
      )}

      <Text style={s.h}>仲いい人の今日の投稿</Text>
      {st.posts.filter((p) => p.dayOffset === 0).map((p) => (
        <View key={p.id} onLayout={(e) => { lay.current[p.id] = { y: e.nativeEvent.layout.y, h: e.nativeEvent.layout.height }; pick(); }}>
          <PostCard post={p} />
        </View>
      ))}
      <BirthdayStory people={story?.list ?? people} start={story ? story.i : null} onClose={() => setStoryState(null)} />
    </ScrollView>
    </Animated.View>
    </View>
  );
}

function PostCard({ post }: { post: Post }) {
  const st = useStore();
  const nav = useNav();
  const u = st.friend(post.from) as Friend;
  const W = post.with.map(st.friend).filter((f): f is Friend => !!f);
  const burst = useRef(new Animated.Value(0)).current;
  const [burstShape, setBurstShape] = useState<Shape | null>(null);

  useEffect(() => {
    const b = st.burst;
    if (!b || b.postId !== post.id) return;
    setBurstShape(b.shape);
    burst.setValue(0);
    Animated.timing(burst, { toValue: 1, duration: 650, useNativeDriver: true }).start(() => setBurstShape(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [st.burst]);

  return (
    // インスタ/BeReal風: 写真は画面の横幅いっぱい（きょう画面の左右16pxの余白を打ち消す）。文字まわりだけ余白
    <View style={{ marginHorizontal: -16, gap: 10 }}>
      <View style={{ paddingHorizontal: 16, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Pressable onPress={() => { if (u.id !== 'me') { fx.tap(); nav.open({ kind: 'profile', id: u.id }); } }} accessibilityLabel={`${u.name}のプロフィール`}
          style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {W.length ? <AvatarPile fs={[u, ...W]} size={34} /> : <LinkAvatar f={u} size={36} />}
          <View style={{ flex: 1 }}>
            <Text style={{ color: C.ink, fontWeight: '800' }}>{W.length ? `${u.name} × ${st.names(W.map((w) => w.id))}` : u.name}</Text>
            {post.remote ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <RemoteMark size={12} /><Sub>とおくから ・ {agoText(post.minutesAgo)}</Sub>
              </View>
            ) : <Sub>{agoText(post.minutesAgo)}</Sub>}
          </View>
        </Pressable>
        {(post.from === 'me' || post.with.includes('me')) && (
          <Button variant="outline" size="sm" className="h-8 px-3" onPress={() => { fx.tap(); st.setShareId(post.id); }} accessibilityLabel="シェア">
            <UIText className="text-xs">シェア</UIText>
          </Button>
        )}
      </View>
      <Text style={{ color: C.ink, fontSize: 18, fontWeight: '800' }}>
        <Text style={{ color: C.accent }}>{shortDate(post.dayOffset)}</Text>
        <Text style={{ color: C.muted }}>  |  </Text>
        {post.title || 'きょうの投稿'}
      </Text>
      {post.text ? <Text style={{ color: C.ink, lineHeight: 22 }}>{post.text}</Text> : null}
      </View>
      <Animated.View ref={(r) => { st.photoRefs.current[post.id] = r as unknown as Measurable | null; }}
        style={{ width: '100%', aspectRatio: post.photo.kind === 'composite' && !post.photo.side ? 3 / 4 : 4 / 3, overflow: 'hidden',
          transform: [{ scale: burst.interpolate({ inputRange: [0, 0.15, 0.5, 1], outputRange: [1, 0.95, 1.01, 1] }) }] }}>
        <PhotoView photo={post.photo} labels={post.photo.kind === 'composite' ? [u.name, ...W.map((w) => w.name)] : undefined} />
        {burstShape && (
          <Animated.View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center',
              opacity: burst.interpolate({ inputRange: [0, 0.55, 1], outputRange: [1, 1, 0] }),
              transform: [{ scale: burst.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.3, 1, 1.25] }) },
                { rotate: burst.interpolate({ inputRange: [0, 1], outputRange: ['-30deg', '0deg'] }) }] }]}
          >
            <ShapeIcon shape={burstShape} size={240} color={C.accent} stroke={8} />
          </Animated.View>
        )}
      </Animated.View>
      <View style={{ paddingHorizontal: 16, gap: 10, paddingBottom: 8 }}>
        <ReactionChain post={post} />
        <Comments post={post} />
      </View>
    </View>
  );
}

/** 届いたハートと星の鎖。誰が送ったかは投稿した本人（一緒に撮った人）だけが押して見られる */
function ReactionChain({ post }: { post: Post }) {
  const st = useStore();
  const [open, setOpen] = useState(false);
  const owner = post.from === 'me' || post.with.includes('me');
  const rs = post.reactions.slice(-8);
  const name = (id: string) => (id === 'me' ? 'あなた' : st.friend(id)?.name ?? '');
  const chain = (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      {rs.length ? rs.map((r, i) => {
        // 本人以外には色で誰か分からないよう、同じ色で出す（自分のだけ白）
        const c = owner ? st.friend(r.who)?.color ?? C.accent : r.who === 'me' ? '#fff' : C.accent;
        const icon = <ShapeIcon shape={r.shape} size={18} color={c} stroke={13} />;
        return r.who === 'me' && !owner ? (
          <Pressable key={i} style={{ marginRight: -3 }} onPress={() => { fx.tap(); st.cancelReaction(post.id); st.show(`${SHAPE_LABEL[r.shape]}を取り消しました`); }}
            accessibilityLabel={`自分の${SHAPE_LABEL[r.shape]}を取り消す`}>{icon}</Pressable>
        ) : <View key={i} style={{ marginRight: -3 }}>{icon}</View>;
      }) : <ShapeIcon shape="heart" size={18} color={C.line} stroke={13} />}
      <Text style={{ color: C.ink, fontWeight: '800', marginLeft: 10 }}>{post.reactions.length}</Text>
      {owner && post.reactions.length > 0 && <Sub style={{ marginLeft: 8 }}>だれから？ ›</Sub>}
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

/** コメント: 新しい2件だけ見せて、押すと下から全部＋書く欄 */
function Comments({ post }: { post: Post }) {
  const st = useStore();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const cs = post.comments || [];
  const who = (id: string) => (id === 'me' ? 'あなた' : st.friend(id)?.name ?? '');
  const send = () => {
    const t = text.trim();
    if (!t) return;
    fx.tap();
    st.addComment(post.id, t);
    setText('');
  };
  const line = (c: { id: string; who: string; text: string }) => (
    <Text key={c.id} style={{ color: C.ink, lineHeight: 20 }} numberOfLines={2}>
      <Text style={{ fontWeight: '800' }}>{who(c.who)}</Text>  {c.text}
    </Text>
  );
  return (
    <>
      <Pressable onPress={() => setOpen(true)} style={{ gap: 4 }} accessibilityLabel={`コメント${cs.length}件を見る・書く`}>
        {cs.length > 2 && <Sub>コメント{cs.length}件をすべて見る</Sub>}
        {cs.slice(-2).map(line)}
        <Sub>{cs.length ? 'コメントする…' : 'コメントを追加…'}</Sub>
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
  h: { color: C.ink, fontSize: 18, fontWeight: '800', marginTop: 4 },
});
