import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, PanResponder, StyleSheet, Text, type ViewStyle } from 'react-native';
import { useStore } from '../store';
import { fx } from '../fx';
import { Post, SHAPE_LABEL } from '../data';
import { useLook } from '../look';
import { ShapeIcon } from './ui';

export const AIM_SIZE = 56;
const MAX = 70, FIRE = 30;

/**
 * 投稿の右下のマーク。下に引っぱって離すと、上の写真へハート/星が飛ぶ。
 * タップでハート⇄星、送ったあとは長押しで取り消し。hint は最初の1回だけ出す使い方
 */
export function AimButton({ post, hint, onThrow, style }: { post: Post; hint: boolean; onThrow: (from: number) => void; style?: ViewStyle }) {
  const st = useStore();
  const look = useLook();
  const mine = post.reactions.find((r) => r.who === 'me');
  const pull = useRef(new Animated.Value(0)).current;
  const nudge = useRef(new Animated.Value(0)).current;
  const live = useRef({ st, mine, post, onThrow });
  useEffect(() => { live.current = { st, mine, post, onThrow }; });

  useEffect(() => {
    if (!hint) { nudge.setValue(0); return; }
    const a = Animated.loop(Animated.sequence([
      Animated.delay(1600),
      Animated.timing(nudge, { toValue: 14, duration: 420, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.spring(nudge, { toValue: 0, bounciness: 16, useNativeDriver: true }),
    ]));
    a.start();
    return () => a.stop();
  }, [hint, nudge]);

  const pan = useMemo(() => {
    let hold: ReturnType<typeof setTimeout> | null = null;
    let done = false;
    const stop = () => { if (hold) clearTimeout(hold); hold = null; };
    const back = () => Animated.spring(pull, { toValue: 0, useNativeDriver: true, speed: 30, bounciness: 16 }).start();
    const amount = (dy: number) => Math.max(0, Math.min(MAX, dy));
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      // 引っぱっている間は、画面のスクロールや「引っぱって更新」に取られないようにする
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        done = false;
        hold = setTimeout(() => {
          const { st: s, mine: m, post: p } = live.current;
          if (!m) return;
          done = true;
          fx.tap();
          s.cancelReaction(p.id);
          s.show(`${SHAPE_LABEL[m.shape]}を取り消しました`);
        }, 550);
      },
      onPanResponderMove: (_, g) => {
        if (Math.abs(g.dx) > 8 || Math.abs(g.dy) > 8) stop();
        pull.setValue(amount(g.dy));
      },
      onPanResponderRelease: (_, g) => {
        stop();
        const { st: s, onThrow: go } = live.current;
        if (!done && g.dy > FIRE) go(amount(g.dy));
        else if (!done && Math.abs(g.dx) < 8 && Math.abs(g.dy) < 8) {
          const next = s.aim === 'heart' ? 'star' : 'heart';
          fx.tap();
          s.setAim(next);
          s.show(`${SHAPE_LABEL[next]}にしました（下に引っぱって離すと送れる）`);
        }
        back();
      },
      onPanResponderTerminate: () => { stop(); back(); },
    });
  }, [pull]);

  return (
    <Animated.View
      {...pan.panHandlers}
      accessibilityRole="button"
      accessibilityLabel={mine ? `${SHAPE_LABEL[mine.shape]}を送りました。長押しで取り消し` : `${SHAPE_LABEL[st.aim]}を送る。下に引っぱって離す。タップで切り替え`}
      style={[s.btn, style, { transform: [{ translateY: Animated.add(pull, nudge) }, { scale: pull.interpolate({ inputRange: [0, MAX], outputRange: [1, 0.8] }) }] }]}
    >
      <ShapeIcon shape={mine ? mine.shape : st.aim} size={34} color={look.ink} stroke={8} fill={!!mine} />
      {hint && <Text style={[s.hint, { color: look.muted }]} numberOfLines={1}>下に引く</Text>}
    </Animated.View>
  );
}

const s = StyleSheet.create({
  btn: { width: AIM_SIZE, height: AIM_SIZE, alignItems: 'center', justifyContent: 'center', userSelect: 'none' },
  hint: { position: 'absolute', bottom: -9, width: 70, textAlign: 'center', fontSize: 11 },
});
