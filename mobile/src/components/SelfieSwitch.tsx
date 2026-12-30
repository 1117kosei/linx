import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { fx } from '../fx';
import { C } from '../theme';

/** 外カメのあとに内カメでも撮るかの切りかえ。全員で1つなので、だれかが変えると全員の画面が変わる。最初はいつもオフ */
export function SelfieSwitch({ on, onChange, label = 'みんなで内カメも撮る' }: { on: boolean; onChange: (on: boolean) => void; label?: string }) {
  return (
    <Pressable onPress={() => { fx.tap(); onChange(!on); }} hitSlop={8} style={s.row} accessibilityRole="switch" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={label}>
      <Text style={s.text}>{label}</Text>
      <View style={[s.track, on && { backgroundColor: C.ink }]}><View style={[s.knob, on && { transform: [{ translateX: 18 }] }]} /></View>
    </Pressable>
  );
}

/** 内カメも撮るときに、どちらから撮るか。これも全員で1つ。最初は外カメから（どちらを表にするかは、撮ったあとに TurnPhoto で選ぶ） */
export function FirstLens({ inner, onChange }: { inner: boolean; onChange: (inner: boolean) => void }) {
  return (
    <View style={s.pick} accessibilityRole="radiogroup" accessibilityLabel="どちらから撮るか">
      {([[false, '外カメから'], [true, '内カメから']] as const).map(([v, label]) => (
        <Pressable key={label} onPress={() => { if (v === inner) return; fx.tap(); onChange(v); }} style={[s.side, v === inner && { backgroundColor: C.ink }]}
          accessibilityRole="radio" accessibilityState={{ checked: v === inner }} aria-checked={v === inner} accessibilityLabel={label}>
          <Text style={[s.text, { fontSize: 14, color: v === inner ? C.bg : C.muted }]}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** フィルムの色を、いっしょに撮った全員の写真にかけるか。これも全員で1つ。最初はいつもオフ */
export function FilmSwitch({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return <SelfieSwitch on={on} onChange={onChange} label="みんなの写真をフィルムの色にする" />;
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 36, alignSelf: 'center' },
  pick: { flexDirection: 'row', alignSelf: 'center', padding: 3, borderRadius: 999, backgroundColor: C.surface2 },
  side: { minHeight: 38, paddingHorizontal: 18, borderRadius: 999, justifyContent: 'center' },
  text: { color: C.ink, fontSize: 15, fontWeight: '700' },
  track: { width: 44, height: 26, borderRadius: 13, padding: 3, backgroundColor: '#B9B9B4' },
  knob: { width: 20, height: 20, borderRadius: 10, backgroundColor: C.bg },
});
