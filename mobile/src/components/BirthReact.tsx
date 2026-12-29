import React, { useEffect, useMemo, useRef, useState } from 'react';
import { type GestureResponderEvent, PanResponder, Platform, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useStore } from '../store';
import { fx } from '../fx';
import type { Friend, Photo, Post, Reaction } from '../data';
import { type Sheet, togetherSheet } from '../photoSheets';
import { useLook } from '../look';
import { birthShape, birthWidth } from './BirthPhoto';
import { BirthMarks, type Mark, sticking } from './BirthMarks';
import { H, TOP } from './DayNumber';

/** 数字の誕生日。友達でない人の分は、反応といっしょに届く。わからなければ null */
export function birthOf(r: Reaction, f?: Friend) {
  const month = f?.month || r.month || 0, day = f?.day || r.day || 0;
  return month && day ? { month, day } : null;
}

/** 人と投稿で決まる、いつも同じ 0〜1 の数 */
const pick = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
const within = (v: number, half: number, all: number) => (all <= half * 2 ? all / 2 : Math.max(half, Math.min(all - half, v)));
/** ガラスのふちと影の分の余白 */
const EDGE = 8;

/** 同じ所に何人も置いたとき、読めるように少しずつ離して見せる（置いた場所そのものは変えない） */
function apart(marks: Mark[], box: { w: number; h: number }) {
  const ms = marks.map((m) => ({ ...m }));
  for (let turn = 0; turn < 40; turn++) {
    let hit = false;
    for (let i = 0; i < ms.length; i++) for (let j = i + 1; j < ms.length; j++) {
      const a = ms[i], b = ms[j];
      const over = { x: (a.w + b.w) / 2 - Math.abs(a.x - b.x), y: (a.size + b.size) * 0.55 - Math.abs(a.y - b.y) };
      if (over.x <= 0 || over.y <= 0) continue;
      hit = true;
      const axis = over.x < over.y ? 'x' : 'y', way = a[axis] < b[axis] ? 1 : -1, by = (over[axis] / 2 + 0.5) * way;
      a[axis] -= by; b[axis] += by;
      for (const m of [a, b]) { m.x = within(m.x, m.w / 2 + EDGE, box.w); m.y = within(m.y, m.size / 2 + EDGE * 2, box.h); }
    }
    if (!hit) break;
  }
  return ms;
}

/**
 * 写真（children）の上に、誕生日の数字をつける。写真を押すと自分の数字がそこにつき（1人1個、もうあれば動く）、数字は指でも動かせる。
 * 写っている人（own）には全員の数字が見えて、押すと名前が出る（hidden なら写真だけ）。ほかの人に見えるのは自分の数字だけ
 */
export function BirthReact({ post, photo, pile, own, hidden, still, children }: { post: Post; /** children が Together のときの写真 */ photo?: Photo; /** ちらした写真のときの、幅 w での置き方 */ pile?: (w: number) => Sheet[]; own: boolean; hidden?: boolean; /** 写真を押しても数字を送らない（右の「送る」だけ） */ still?: boolean; children: React.ReactNode }) {
  const st = useStore();
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const sheets = useMemo(() => (pile ? pile(box.w) : photo ? [togetherSheet(photo, box.w)] : []), [pile, photo, box.w]);
  const seen = hidden ? [] : post.reactions.filter((r) => (own ? r.who !== 'me' : r.who === 'me'));
  const unit = Math.min(box.w / 393, 1.4);
  const size = unit * (own ? (seen.length > 6 ? 34 : 40) : 48);

  const marks: Mark[] = !box.w ? [] : apart(seen.flatMap((r) => {
    const b = birthOf(r, st.friend(r.who));
    if (!b) return [];
    const at = (r.who === 'me' && drag) || { x: r.x ?? 0.2 + 0.6 * pick(`x${r.who}${post.id}`), y: r.y ?? 0.15 + 0.7 * pick(`y${r.who}${post.id}`) };
    const w = birthWidth(b.month, b.day, size);
    return [{ ...b, key: `${post.id}:${r.who}`, who: r.who, w, size, rot: (pick(r.who + post.id) - 0.5) * 0.34, x: within(at.x * box.w, w / 2 + EDGE, box.w), y: within(at.y * box.h, size / 2 + EDGE * 2, box.h) }];
  }), box);

  const put = (x: number, y: number) => {
    const first = !seen.length;
    if (first) sticking(`${post.id}:me`);
    st.react(post.id, { x: Math.max(0, Math.min(1, x)), y: Math.max(0, Math.min(1, y)) });
    if (!first) { fx.tap(); return; }
    st.setBirthTaught(true);
    fx.heart();
    st.show(`${st.names([post.from, ...post.with])}に誕生日を送った！`);
  };
  const press = (e: GestureResponderEvent) => {
    // Webではクリックの場所が offsetX に入る。キーボードで押したときは場所がないので、まん中につける
    const n = e.nativeEvent as unknown as { locationX?: number; locationY?: number; offsetX?: number; offsetY?: number; detail?: number };
    const x = Platform.OS === 'web' ? n.offsetX : n.locationX, y = Platform.OS === 'web' ? n.offsetY : n.locationY;
    if (x === undefined || y === undefined || (Platform.OS === 'web' && !n.detail)) put(0.5, 0.5);
    else put(x / box.w, y / box.h);
  };

  return (
    <View onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {children}
      {marks.length > 0 && <BirthMarks marks={marks} w={box.w} h={box.h} still={!!drag} sheets={sheets} />}
      {!own && !still && (
        <Pressable style={StyleSheet.absoluteFill} onPress={press} accessibilityRole="button"
          accessibilityLabel={seen.length ? '写真。押すと、自分の誕生日がそこへ動く' : '写真。押すと、自分の誕生日を送る'} />
      )}
      {marks.map((m) => (own ? (
        <Pressable key={m.key} style={hit(m)} accessibilityRole="button" accessibilityLabel={`${st.friend(m.who)?.name ?? ''}から届いた ${m.month}.${m.day}`}
          onPress={() => { fx.tap(); st.show(`${m.month}.${m.day}　${st.friend(m.who)?.name ?? ''}から`); }} />
      ) : (
        <Mine key={m.key} mark={m} onMove={(x, y) => setDrag({ x: x / box.w, y: y / box.h })}
          onEnd={(x, y) => { setDrag(null); if (x !== undefined && y !== undefined) put(x / box.w, y / box.h); }} />
      )))}
    </View>
  );
}

const HIDDEN = 'linx-birth-hidden';
const readHidden = (): string[] => { try { return JSON.parse(localStorage.getItem(HIDDEN) ?? '[]'); } catch { return []; } };

/** 自分の投稿の写真に、届いた数字を重ねるかどうか。投稿ごとに、このスマホの中だけで覚える */
export function useBirthHidden(id: string) {
  const [hidden, setHidden] = useState(() => readHidden().includes(id));
  const toggle = () => {
    const rest = readHidden().filter((x) => x !== id);
    try { localStorage.setItem(HIDDEN, JSON.stringify(hidden ? rest : [...rest, id].slice(-400))); } catch { /* 覚えられなくても、今は切りかわる */ }
    setHidden(!hidden);
  };
  return [hidden, toggle] as const;
}

const hit = (m: Mark): ViewStyle => ({ position: 'absolute', left: m.x - m.w / 2 - 4, top: m.y - m.size / 2 - 6, width: m.w + 8, height: m.size + 12, transform: [{ rotate: `${m.rot}rad` }] });

/** 自分の数字の、指でつかむところ。動かしている間は、スクロール・更新・裏返しに取られない */
function Mine({ mark, onMove, onEnd }: { mark: Mark; onMove: (x: number, y: number) => void; onEnd: (x?: number, y?: number) => void }) {
  const live = useRef({ mark, onMove, onEnd });
  useEffect(() => { live.current = { mark, onMove, onEnd }; });
  const pan = useMemo(() => {
    let from = { x: 0, y: 0 }, moved = false;
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => { from = { x: live.current.mark.x, y: live.current.mark.y }; moved = false; },
      onPanResponderMove: (_, g) => { if (moved || Math.hypot(g.dx, g.dy) > 4) { moved = true; live.current.onMove(from.x + g.dx, from.y + g.dy); } },
      onPanResponderRelease: (_, g) => (moved ? live.current.onEnd(from.x + g.dx, from.y + g.dy) : live.current.onEnd()),
      onPanResponderTerminate: () => live.current.onEnd(),
    });
  }, []);
  return <View {...pan.panHandlers} accessibilityLabel={`自分の誕生日 ${mark.month}.${mark.day}。指で動かせる`} style={[hit(mark), grab]} />;
}
const grab = Platform.OS === 'web' ? ({ touchAction: 'none', cursor: 'grab', userSelect: 'none' } as unknown as ViewStyle) : undefined;

/** 投稿の右の、自分の誕生日。押すと写真のどこか（人ごとに違う所）に送る。送ってあれば取り消す */
export function BirthButton({ post, style }: { post: Post; style?: ViewStyle }) {
  const st = useStore();
  const { ink, muted } = useLook();
  const me = st.friend('me');
  if (!me?.month) return null;
  const sent = post.reactions.some((r) => r.who === 'me');
  const { d, W } = birthShape(me.month, me.day);
  const tall = Math.min(26, (68 * H) / W);
  const press = () => {
    if (sent) { fx.tap(); st.cancelReaction(post.id); return; }
    st.setBirthTaught(true);
    const key = st.live?.myId ?? 'me';
    sticking(`${post.id}:me`);
    st.react(post.id, { x: 0.25 + 0.5 * pick(`x${key}${post.id}`), y: 0.2 + 0.6 * pick(`y${key}${post.id}`) });
    fx.heart();
    st.show(`${st.names([post.from, ...post.with])}に誕生日を送った！`);
  };
  return (
    <Pressable onPress={press} hitSlop={6} accessibilityRole="button" accessibilityLabel={sent ? '送った誕生日を取り消す' : `自分の誕生日 ${me.month}.${me.day} を送る`}
      style={({ pressed }) => [{ minWidth: 56, minHeight: 50, alignItems: 'center', justifyContent: 'center', gap: 5, opacity: pressed ? 0.6 : 1 }, style]}>
      <Svg width={(tall * W) / H} height={tall} viewBox={`-30 ${-TOP - 30} ${W + 60} ${H + 60}`}>
        <Path d={d} fill={sent ? ink : 'none'} stroke={ink} strokeWidth={sent ? 0 : 52} strokeLinejoin="round" />
      </Svg>
      <Text style={{ color: muted, fontSize: 12 }}>{sent ? '取り消す' : '送る'}</Text>
    </Pressable>
  );
}
