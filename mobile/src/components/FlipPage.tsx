import React, { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, PanResponder, Platform, StyleSheet, View } from 'react-native';
import { C } from '../theme';
import { fx } from '../fx';

export type Side = 'front' | 'back';
export type FlipHandle = { flip: () => void };

// 角度ごとの「浮き」（0=置いてある、1=ちょうど真横でいちばん浮いている）
const STEPS = Array.from({ length: 25 }, (_, i) => i * 15 - 180);
const lift = (deg: number) => Math.sin((Math.abs(deg) / 180) * Math.PI);

/**
 * 画面を1枚のカードのように裏返す。横に引っぱると指について回り、少し小さく浮いて、置くともとの大きさに戻る。
 * 表と裏は両方とも置いたままにして、止まっている間は向いているほうだけをふつうの画面として出す（回転をかけない）
 */
export function FlipPage({ ref, side, onSide, enabled, nudge, onStart, front, back, backColor, backSound = 'neon', style }: {
  ref?: React.Ref<FlipHandle>; side: Side; /** swiped=指でめくった（文字を押したのではない） */ onSide: (s: Side, swiped: boolean) => void; enabled: boolean;
  /** 裏があることを知らせるために、1回だけ少し傾ける */
  nudge?: boolean; onStart?: () => void; front: React.ReactNode; back: React.ReactNode; backColor: string; /** 裏にしたときの音。flip=裏にするときも、めくる音 */ backSound?: 'neon' | 'match' | 'flip'; style?: object;
}) {
  const deg = useRef(new Animated.Value(0)).current; // 今の面から何度回したか（-180〜180）
  const [turning, setTurning] = useState(false);
  const width = useRef(390);
  const calm = useRef(false); // 「視差効果を減らす」の設定
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then((v) => { calm.current = v; }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => { calm.current = v; });
    return () => sub.remove();
  }, []);

  // パソコンのマウスだと、引っぱって離したところのボタンまで押されてしまうので、そのクリックは止める
  const box = useRef<React.ComponentRef<typeof View>>(null);
  const pulled = useRef(false);
  useEffect(() => {
    if (Platform.OS !== 'web' || !box.current) return;
    const el = box.current as unknown as HTMLElement;
    const down = () => { pulled.current = false; };
    const click = (e: MouseEvent) => { if (pulled.current) { pulled.current = false; e.stopPropagation(); e.preventDefault(); } };
    el.addEventListener('pointerdown', down, true);
    el.addEventListener('click', click, true);
    return () => { el.removeEventListener('pointerdown', down, true); el.removeEventListener('click', click, true); };
  }, []);

  const live = useRef({ side, onSide, enabled, onStart, backSound, busy: false });
  Object.assign(live.current, { side, onSide, enabled, onStart, backSound });

  const { begin, settle, pan } = useMemo(() => {
    const begin = () => { live.current.busy = true; live.current.onStart?.(); setTurning(true); };
    const settle = (from: number, to: number, swiped = true) => {
      const done = () => {
        if (to) { fx.snap(); if (live.current.side === 'front' && live.current.backSound !== 'flip') fx[live.current.backSound](); live.current.onSide(live.current.side === 'front' ? 'back' : 'front', swiped); }
        deg.setValue(0);
        setTurning(false);
        live.current.busy = false;
      };
      const ms = calm.current ? 0 : Math.max(180, Math.abs(to - from) * 3.6);
      // 裏にするときは裏の音（ネオンかろうそく）だけ、表に戻すときはめくる音だけ（重なると気持ちわるいので）
      if (to && (live.current.side === 'back' || live.current.backSound === 'flip')) fx.flip(ms);
      if (!ms) { done(); return; }
      Animated.timing(deg, { toValue: to, duration: ms, easing: Easing.inOut(Easing.quad), useNativeDriver: false }).start(done);
    };
    const angle = (dx: number) => Math.max(-180, Math.min(180, (dx / width.current) * 200));
    const pan = PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => live.current.enabled && !live.current.busy && Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => { pulled.current = true; begin(); },
      onPanResponderMove: (_, g) => { if (!calm.current) deg.setValue(angle(g.dx)); },
      onPanResponderRelease: (_, g) => {
        const a = angle(g.dx);
        // 4分の1より多く回したか、はらったときは裏返す。それ以外は戻す
        const go = Math.abs(a) > 45 || (Math.abs(g.vx) > 0.4 && Math.sign(g.vx) === Math.sign(a));
        settle(a, go ? Math.sign(a) * 180 : 0);
      },
      onPanResponderTerminate: (_, g) => settle(angle(g.dx), 0),
    });
    return { begin, settle, pan };
  }, [deg]);

  useImperativeHandle(ref, () => ({ flip: () => { if (live.current.enabled && !live.current.busy) { begin(); settle(0, -180, false); } } }), [begin, settle]);

  useEffect(() => {
    if (!nudge || !enabled) return;
    const t = setTimeout(() => {
      if (live.current.busy || calm.current) return;
      begin();
      Animated.sequence([
        Animated.timing(deg, { toValue: -22, duration: 340, easing: Easing.out(Easing.quad), useNativeDriver: false }),
        Animated.timing(deg, { toValue: 0, duration: 420, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
      ]).start(() => { setTurning(false); live.current.busy = false; });
    }, 1200);
    return () => clearTimeout(t);
  }, [nudge, enabled, begin, deg]);

  const by = (f: (up: number) => number) => deg.interpolate({ inputRange: STEPS, outputRange: STEPS.map((d) => f(lift(d))) });
  const face = (which: Side, body: React.ReactNode) => {
    const on = side === which;
    const turn = on ? ['-180deg', '180deg'] : ['0deg', '360deg'];
    return (
      <Animated.View key={which} pointerEvents={on ? 'auto' : 'none'} style={[StyleSheet.absoluteFill, { zIndex: on ? 1 : 0 },
        turning ? { backfaceVisibility: 'hidden', transform: [{ perspective: 1300 }, { scale: by((u) => 1 - 0.2 * u) }, { rotateY: deg.interpolate({ inputRange: [-180, 180], outputRange: turn }) }] } : { opacity: on ? 1 : 0 }]}>
        {turning && <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: 26, boxShadow: '0 24px 48px rgba(0,0,0,.35)', opacity: by((u) => u) }]} />}
        <Animated.View style={{ flex: 1, backgroundColor: which === 'back' ? backColor : C.bg, overflow: 'hidden', borderRadius: turning ? by((u) => 26 * u) : 0 }}>
          <Hidden when={!on}>{body}</Hidden>
          {turning && <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity: by((u) => 0.22 * u) }]} />}
        </Animated.View>
      </Animated.View>
    );
  };
  return (
    <View ref={box} style={[{ flex: 1, overflow: 'hidden', backgroundColor: side === 'back' ? (turning ? '#1A1626' : backColor) : turning ? C.surface2 : C.bg }, turning && noSelect, style]} onLayout={(e) => { width.current = e.nativeEvent.layout.width || 390; }} {...pan.panHandlers}>
      {face('front', front)}
      {enabled && face('back', back)}
    </View>
  );
}

const noSelect = { userSelect: 'none' } as const;

/** 見えていない面は、読み上げやキーボードでも選べないようにする */
function Hidden({ when, children }: { when: boolean; children: React.ReactNode }) {
  const box = useRef<React.ComponentRef<typeof View>>(null);
  useEffect(() => { if (Platform.OS === 'web' && box.current) (box.current as unknown as HTMLElement).inert = when; }, [when]);
  return <View ref={box} style={{ flex: 1 }} aria-hidden={when} accessibilityElementsHidden={when} importantForAccessibility={when ? 'no-hide-descendants' : 'auto'}>{children}</View>;
}
