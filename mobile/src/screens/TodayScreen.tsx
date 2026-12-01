import React, { useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../store';
import { C, card } from '../theme';
import { fx, chime } from '../fx';
import { agoText, daysUntil, Friend, Post, Shape, SHAPE_LABEL, shortDate } from '../data';
import { Avatar, AvatarPile, Logo, PhotoView, ShapeIcon, Sub } from '../components/ui';
import { PostButton, useNav } from '../nav';

export default function TodayScreen() {
  const st = useStore();
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const stars = st.friends.filter((f) => daysUntil(f.month, f.day) === 0);
  const soon = st.friends
    .filter((f) => { const n = daysUntil(f.month, f.day); return n > 0 && n <= 14; })
    .sort((a, b) => daysUntil(a.month, a.day) - daysUntil(b.month, b.day));

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: 140, paddingHorizontal: 16, gap: 18 }}>
      <View style={{ alignItems: 'center' }}><Logo /></View>

      {/* 誕生日の人（ストーリー風の丸） */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingVertical: 4 }}>
        {[...stars, ...soon].map((f) => {
          const n = daysUntil(f.month, f.day);
          return (
            <View key={f.id} style={{ alignItems: 'center', width: 70, gap: 4 }}>
              {n === 0 && <Text style={{ position: 'absolute', top: -12, zIndex: 2, fontSize: 18 }}>👑</Text>}
              <Avatar f={f} size={62} ring={n === 0 ? C.gold : C.accent} />
              <Text style={{ color: C.ink, fontSize: 12, fontWeight: '700' }}>{f.name}</Text>
              <Text style={{ color: n === 0 ? C.gold : C.muted, fontSize: 10, fontWeight: '700' }}>{n === 0 ? '今日🎂' : `あと${n}日`}</Text>
            </View>
          );
        })}
      </ScrollView>

      <Text style={s.h}>きょうの投稿</Text>
      {st.postedToday ? (
        <View style={card}><Text style={{ color: C.muted, textAlign: 'center' }}>今日の投稿をしました。また明日！（何回でも撮れます）</Text></View>
      ) : null}
      <Pressable onPress={nav.openLink} style={[card, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ color: C.ink, fontSize: 17, fontWeight: '800' }}>今日会った人とリンクして撮る</Text>
          <Sub>スマホを重ねて振ると、みんなで同時に撮れます</Sub>
        </View>
        <PostButton onPress={nav.openLink} small />
      </Pressable>

      <Text style={s.h}>仲いい人の今日の投稿</Text>
      {st.posts.filter((p) => p.dayOffset === 0).map((p) => <PostCard key={p.id} post={p} />)}
    </ScrollView>
  );
}

function PostCard({ post }: { post: Post }) {
  const st = useStore();
  const u = st.friend(post.from) as Friend;
  const W = post.with.map(st.friend).filter((f): f is Friend => !!f);
  const burst = useRef(new Animated.Value(0)).current;
  const [burstShape, setBurstShape] = useState<Shape | null>(null);

  const onThrow = (shape: Shape) => {
    setBurstShape(shape);
    burst.setValue(0);
    Animated.timing(burst, { toValue: 1, duration: 650, useNativeDriver: true }).start(() => setBurstShape(null));
    fx.pop();
    chime(1);
    const prev = st.react(post.id, shape);
    const G = [u, ...W].filter((f) => f.id !== 'me');
    if (prev) st.show(`${SHAPE_LABEL[shape]}を送り直しました`);
    else st.show(G.length ? `${st.names(G.map((g) => g.id))}に${SHAPE_LABEL[shape]}を送った！` : `${SHAPE_LABEL[shape]}を送った！`);
  };

  return (
    <View style={[card, { gap: 10 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {W.length ? <AvatarPile fs={[u, ...W]} size={34} /> : <Avatar f={u} size={36} />}
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.ink, fontWeight: '800' }}>{W.length ? `${u.name} × ${st.names(W.map((w) => w.id))}` : u.name}</Text>
          <Sub>{agoText(post.minutesAgo)}</Sub>
        </View>
      </View>
      <Text style={{ color: C.ink, fontSize: 18, fontWeight: '800' }}>
        <Text style={{ color: C.accent }}>{shortDate(post.dayOffset)}</Text>
        <Text style={{ color: C.muted }}>  |  </Text>
        {post.title || 'きょうの投稿'}
      </Text>
      {post.text ? <Text style={{ color: C.ink, lineHeight: 22 }}>{post.text}</Text> : null}
      <View style={{ width: '100%', aspectRatio: post.photo.kind === 'composite' ? 3 / 4 : 4 / 3, borderRadius: 14, overflow: 'hidden' }}>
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
      </View>
      <ReactionBar post={post} onThrow={onThrow} />
    </View>
  );
}

/** 反応はハートと星。右の丸を下に引っ張って離すと送れる（パチンコ）。タップで形を切り替え */
function ReactionBar({ post, onThrow }: { post: Post; onThrow: (s: Shape) => void }) {
  const st = useStore();
  const [shape, setShape] = useState<Shape>('heart');
  const shapeRef = useRef(shape);
  shapeRef.current = shape;
  const pull = useRef(new Animated.Value(0)).current;
  const mine = post.reactions.find((r) => r.who === 'me');

  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_, g) => pull.setValue(Math.max(0, Math.min(70, g.dy))),
    onPanResponderRelease: (_, g) => {
      if (g.dy > 36) onThrow(shapeRef.current);
      else if (Math.abs(g.dx) < 8 && Math.abs(g.dy) < 8) {
        fx.tap();
        setShape((x) => (x === 'heart' ? 'star' : 'heart'));
      }
      Animated.spring(pull, { toValue: 0, useNativeDriver: true, speed: 30, bounciness: 16 }).start();
    },
    onPanResponderTerminate: () => Animated.spring(pull, { toValue: 0, useNativeDriver: true }).start(),
  }), [onThrow, pull]);

  const rs = post.reactions.slice(-8);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ flex: 1, gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          {rs.length ? rs.map((r, i) => {
            const c = st.friend(r.who)?.color ?? C.accent;
            const icon = <ShapeIcon shape={r.shape} size={18} color={c} stroke={13} />;
            return r.who === 'me' ? (
              <Pressable key={i} style={{ marginRight: -3 }} onPress={() => { fx.tap(); st.cancelReaction(post.id); st.show(`${SHAPE_LABEL[r.shape]}を取り消しました`); }}
                accessibilityLabel={`自分の${SHAPE_LABEL[r.shape]}を取り消す`}>{icon}</Pressable>
            ) : <View key={i} style={{ marginRight: -3 }}>{icon}</View>;
          }) : <ShapeIcon shape="heart" size={18} color={C.line} stroke={13} />}
          <Text style={{ color: C.ink, fontWeight: '800', marginLeft: 10 }}>{post.reactions.length}</Text>
        </View>
        <Sub style={{ fontSize: 11 }}>{mine ? '自分のをタップで取り消し' : '右の丸を下に引っ張って離すと送れる（タップでハート⇄星）'}</Sub>
      </View>
      <Animated.View
        {...pan.panHandlers}
        accessibilityRole="button"
        accessibilityLabel={`${SHAPE_LABEL[shape]}を送る。下に引っ張って離す。タップで切り替え`}
        style={[s.token, mine && { backgroundColor: C.ink }, { transform: [{ translateY: pull }, { scale: pull.interpolate({ inputRange: [0, 70], outputRange: [1, 0.85] }) }] }]}
      >
        <ShapeIcon shape={shape} size={26} color={mine ? C.accent : '#fff'} stroke={11} />
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  h: { color: C.ink, fontSize: 18, fontWeight: '800', marginTop: 4 },
  token: {
    width: 52, height: 52, borderRadius: 26, backgroundColor: C.surface2, borderWidth: 1, borderColor: C.line,
    alignItems: 'center', justifyContent: 'center',
  },
});
