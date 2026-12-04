import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, PanResponder, StyleSheet, Text, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import { Measurable, useStore } from '../store';
import { C } from '../theme';
import { chime, fx } from '../fx';
import { Friend, Shape, SHAPE_LABEL } from '../data';
import { ShapeIcon } from './ui';

/**
 * ＋の上に浮かぶ小さなマーク。
 * 下に引っ張って離す（パチンコ）→ 画面でいちばん大きく見えている投稿にハート/星を送る。
 * タップでハート⇄星、送ったあとは長押しで取り消し。
 */
export default function AimToken({ bottom }: { bottom: number }) {
  const st = useStore();
  const pull = useRef(new Animated.Value(0)).current;
  const pullNum = useRef(0);
  const lp = useRef<ReturnType<typeof setTimeout> | null>(null);
  const did = useRef(false);
  const ref = useRef(st);
  ref.current = st;
  // 重ねている面の位置と大きさ（パソコンで中央寄せのときもずれないように、画面全体ではなくここを基準にする）
  const box = useRef<Measurable | null>(null);
  // 投げたマーク: ＋の上から投稿の写真のまん中まで、回りながら大きくなって飛ぶ
  const fly = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const flyT = useRef(new Animated.Value(0)).current;
  const [flying, setFlying] = useState<Shape | null>(null);
  const bottomRef = useRef(bottom);
  bottomRef.current = bottom;

  const land = (postId: string, shape: Shape) => {
    const s = ref.current, p = s.posts.find((x) => x.id === postId);
    if (!p) return;
    const prev = s.react(p.id, shape);
    s.setAimTaught(true);
    s.fire(p.id, shape);
    fx.pop();
    chime(1);
    const G = [p.from, ...p.with].filter((id) => id !== 'me').map(s.friend).filter((f): f is Friend => !!f);
    const L = SHAPE_LABEL[shape];
    s.show(prev ? `${L}を送り直しました（前の${SHAPE_LABEL[prev]}は消えました）` : G.length ? `${s.names(G.map((f) => f.id))}に${L}を送った！` : `${L}を送った！`);
  };

  const toss = (postId: string, shape: Shape, power: number) => {
    const start = (ox: number, oy: number, width: number, height: number) => {
    const sx = width / 2, sy = height - bottomRef.current - 29;
    const go = (tx: number, ty: number) => {
      fly.setValue({ x: sx, y: sy - power * 0.6 });
      flyT.setValue(0);
      setFlying(shape);
      fx.tap();
      const dur = 460 - Math.min(power, 80) * 1.5;
      Animated.parallel([
        Animated.timing(fly.x, { toValue: tx, duration: dur, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(fly.y, { toValue: ty, duration: dur, easing: Easing.bezier(0.2, 0.9, 0.3, 1), useNativeDriver: true }),
        Animated.timing(flyT, { toValue: 1, duration: dur, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      ]).start(() => { setFlying(null); land(postId, shape); });
    };
    const v = ref.current.photoRefs.current[postId];
    if (v && v.measureInWindow) v.measureInWindow((x, y, w, h) => go(x - ox + w / 2, y - oy + h / 2));
    else go(width / 2, height * 0.4);
    };
    const b = box.current;
    if (b) b.measureInWindow(start);
    else start(0, 0, 390, 800);
  };

  const post = st.posts.find((p) => p.id === st.target);
  const mine = post?.reactions.find((r) => r.who === 'me');

  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => {
      did.current = false;
      lp.current = setTimeout(() => {
        const s = ref.current, p = s.posts.find((x) => x.id === s.target);
        const m = p?.reactions.find((r) => r.who === 'me');
        if (p && m && pullNum.current < 8) {
          did.current = true;
          fx.tap();
          s.cancelReaction(p.id);
          s.show(`${SHAPE_LABEL[m.shape]}を取り消しました`);
        }
      }, 550);
    },
    onPanResponderMove: (_, g) => {
      const v = Math.max(0, Math.min(80, g.dy));
      pullNum.current = v;
      pull.setValue(v);
      if (v > 8 && lp.current) { clearTimeout(lp.current); lp.current = null; }
    },
    onPanResponderRelease: (_, g) => {
      if (lp.current) { clearTimeout(lp.current); lp.current = null; }
      const s = ref.current;
      if (!did.current) {
        if (g.dy > 30 && s.target) {
          toss(s.target, s.aim, Math.max(0, Math.min(80, g.dy)));
        } else if (Math.abs(g.dx) < 8 && Math.abs(g.dy) < 8) {
          fx.tap();
          const nx = s.aim === 'heart' ? 'star' : 'heart';
          s.setAim(nx);
          s.show(`${SHAPE_LABEL[nx]}にしました（下に引っ張って離すと送れる）`);
        }
      }
      pullNum.current = 0;
      Animated.spring(pull, { toValue: 0, useNativeDriver: false, speed: 30, bounciness: 16 }).start();
    },
    onPanResponderTerminate: () => {
      if (lp.current) { clearTimeout(lp.current); lp.current = null; }
      pullNum.current = 0;
      Animated.spring(pull, { toValue: 0, useNativeDriver: false }).start();
    },
  }), [pull]);

  if (!post && !flying) return null;
  return (
    <View ref={(r) => { box.current = r as unknown as Measurable | null; }} pointerEvents="box-none" style={[StyleSheet.absoluteFill, { alignItems: 'center' }]}>
      {flying && (
        <Animated.View pointerEvents="none" style={{ position: 'absolute', left: -60, top: -60, width: 120, height: 120, alignItems: 'center', justifyContent: 'center', zIndex: 20,
          transform: [{ translateX: fly.x }, { translateY: fly.y },
            { scale: flyT.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) },
            { rotate: flyT.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}>
          <ShapeIcon shape={flying} size={110} color={C.accent} stroke={9} fill />
        </Animated.View>
      )}
      {/* 引っ張っている間のゴム */}
      <Animated.View pointerEvents="none" style={{ position: 'absolute', bottom: Animated.subtract(bottom + 29, pull), height: pull, width: 2, alignItems: 'center' }}>
        <Svg width={2} height="100%"><Line x1={1} y1={0} x2={1} y2="100%" stroke={C.accent} strokeWidth={2} strokeDasharray="3 3" /></Svg>
      </Animated.View>
      {post && <Animated.View
        {...pan.panHandlers}
        accessibilityRole="button"
        accessibilityLabel={mine ? `${SHAPE_LABEL[mine.shape]}を送りました。長押しで取り消し` : `${SHAPE_LABEL[st.aim]}を送る。下に引っ張って離す。タップで切り替え`}
        style={[s.token, { bottom }, mine && { backgroundColor: 'rgba(255,255,255,0.92)' }, {
          transform: [{ translateY: pull }, { scale: pull.interpolate({ inputRange: [0, 80], outputRange: [1, 0.82] }) }],
        }]}
      >
        <ShapeIcon shape={st.aim} size={32} color={mine ? C.accent : '#fff'} stroke={11} fill={!!mine} />
      </Animated.View>}
      {post && !mine && !st.aimTaught && <Coach bottom={bottom} shape={st.aim} />}
    </View>
  );
}

/**
 * 最初の1回だけ出す見本。文字は少しにして、動きで見せる:
 * 指の丸がマークを下に引っぱる → はなすと、うすいハートが写真へ飛んでいく（くり返し）。1回送れたら二度と出ない
 */
function Coach({ bottom, shape }: { bottom: number; shape: Shape }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.sequence([
      Animated.timing(t, { toValue: 1, duration: 2200, easing: Easing.linear, useNativeDriver: true }),
      Animated.delay(500),
    ]));
    a.start();
    return () => a.stop();
  }, [t]);
  const at = (i: number[], o: (number | string)[]) => t.interpolate({ inputRange: i, outputRange: o as number[], extrapolate: 'clamp' });
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom, height: 58, alignItems: 'center', justifyContent: 'center' }}>
      {/* 写真へ飛んでいく見本のハート */}
      <Animated.View style={{ position: 'absolute', opacity: at([0, 0.52, 0.56, 0.84, 0.95], [0, 0, 1, 1, 0]),
        transform: [{ translateY: at([0.55, 0.95], [0, -240]) }, { scale: at([0.55, 0.95], [0.9, 2.3]) }, { rotate: t.interpolate({ inputRange: [0.55, 0.95], outputRange: ['0deg', '200deg'], extrapolate: 'clamp' }) }] }}>
        <ShapeIcon shape={shape} size={30} color={C.accent} stroke={11} fill />
      </Animated.View>
      {/* 引っぱる線 */}
      <Animated.View style={{ position: 'absolute', top: 29, width: 2, height: 46, opacity: at([0.12, 0.2, 0.5, 0.56], [0, 0.7, 0.7, 0]),
        transform: [{ translateY: -23 }, { scaleY: at([0.15, 0.5], [0.01, 1]) }, { translateY: 23 }] }}>
        <Svg width={2} height={46}><Line x1={1} y1={0} x2={1} y2={46} stroke="#fff" strokeWidth={2} strokeDasharray="3 3" /></Svg>
      </Animated.View>
      {/* 指の丸: ふれる → 下へ引っぱる → はなす */}
      <Animated.View style={[s.finger, {
        opacity: at([0, 0.1, 0.5, 0.58], [0, 1, 1, 0]),
        transform: [{ translateY: at([0.15, 0.5], [0, 46]) }, { scale: at([0, 0.1, 0.5, 0.58], [1.5, 1, 1, 1.6]) }],
      }]} />
      {/* ひとことラベル（ガラス風） */}
      <View style={s.label}>
        <Text style={{ color: '#fff', fontWeight: '800', fontSize: 13, letterSpacing: 0.5 }}>ひっぱって、はなす</Text>
        <Text style={{ color: 'rgba(255,255,255,.6)', fontSize: 11 }}>タップでハート ⇄ 星</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  finger: { position: 'absolute', width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.28)', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.85)' },
  label: { position: 'absolute', bottom: 70, alignItems: 'center', gap: 1, paddingVertical: 7, paddingHorizontal: 14, borderRadius: 999,
    backgroundColor: 'rgba(16,16,22,0.78)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  token: {
    position: 'absolute', width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(20,20,26,0.82)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)',
    shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 8,
  },
});
