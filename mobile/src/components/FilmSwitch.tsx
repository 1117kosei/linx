import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { fx } from '../fx';
import { C } from '../theme';

/** フィルムの色を、いっしょに撮った全員の写真にかけるか。全員で1つなので、だれかが変えると全員の画面が変わる。最初はいつもオフ */
export function FilmSwitch({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  const label = 'みんなの写真をフィルムの色にする';
  return (
    <Pressable onPress={() => { fx.tap(); onChange(!on); }} hitSlop={8} style={s.row} accessibilityRole="switch" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={label}>
      <Text style={s.text}>{label}</Text>
      <View style={[s.track, on && { backgroundColor: C.ink }]}><View style={[s.knob, on && { transform: [{ translateX: 18 }] }]} /></View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 36, alignSelf: 'center' },
  text: { color: C.ink, fontSize: 15, fontWeight: '700' },
  track: { width: 44, height: 26, borderRadius: 13, padding: 3, backgroundColor: '#B9B9B4' },
  knob: { width: 20, height: 20, borderRadius: 10, backgroundColor: C.bg },
});
