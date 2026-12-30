import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { fx } from '../fx';
import { C } from '../theme';

/** いつも両方のカメラで撮るので、どちらから撮るか。全員で1つで、最初は外カメから（どちらを表にするかは、撮ったあとに TurnPhoto で選ぶ） */
export function FirstLens({ inner, onChange }: { inner: boolean; onChange: (inner: boolean) => void }) {
  return (
    <View style={s.pick} accessibilityRole="radiogroup" accessibilityLabel="どちらから撮るか">
      {([[false, '外カメから'], [true, '内カメから']] as const).map(([v, label]) => (
        <Pressable key={label} onPress={() => { if (v === inner) return; fx.tap(); onChange(v); }} style={[s.side, v === inner && { backgroundColor: C.ink }]}
          accessibilityRole="radio" accessibilityState={{ checked: v === inner }} aria-checked={v === inner} accessibilityLabel={label}>
          <Text style={[s.text, { color: v === inner ? C.bg : C.muted }]}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  pick: { flexDirection: 'row', alignSelf: 'center', padding: 3, borderRadius: 999, backgroundColor: C.surface2 },
  side: { minHeight: 38, paddingHorizontal: 18, borderRadius: 999, justifyContent: 'center' },
  text: { fontSize: 14, fontWeight: '700' },
});
