import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { C } from '../theme';
import { fx } from '../fx';
import type { Friend } from '../data';
import { LinkAvatar } from './LinkAvatar';
import { Sub } from './ui';

/** 人をえらぶ行。右の丸にチェックがつく。disabled はえらべない（sub に理由） */
export function PickRow({ f, on, onPress, disabled, sub }: { f: Friend; on: boolean; onPress: () => void; disabled?: boolean; sub?: string }) {
  return (
    <Pressable onPress={() => { fx.tap(); onPress(); }} disabled={disabled} accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled }} accessibilityLabel={f.name}
      style={{ opacity: disabled ? 0.45 : 1 }} className="flex-row items-center gap-3 rounded-[22px] border border-border bg-card p-3 active:opacity-80">
      <LinkAvatar f={f} size={40} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: C.ink, fontWeight: '800' }}>{f.name}</Text>
        {sub ? <Sub>{sub}</Sub> : null}
      </View>
      <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: on ? 0 : 1.5, borderColor: C.line, backgroundColor: on ? C.ink : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
        {on && <Text style={{ color: C.bg, fontSize: 13, fontWeight: '900' }}>✓</Text>}
      </View>
    </Pressable>
  );
}
