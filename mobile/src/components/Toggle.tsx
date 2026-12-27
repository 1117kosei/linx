import React from 'react';
import { Switch } from 'react-native';
import { C } from '../theme';
import { fx } from '../fx';

/** 設定のオン・オフ */
export function Toggle({ on, label, busy, onChange }: { on: boolean; label: string; busy?: boolean; onChange: (v: boolean) => void }) {
  // activeThumbColor: Web版だけの指定（ないと、オンのとき丸が緑になる）
  return <Switch {...({ activeThumbColor: '#fff' } as object)} value={on} disabled={busy} onValueChange={(v) => { fx.tap(); onChange(v); }} trackColor={{ true: C.ink, false: C.line }} thumbColor="#fff" ios_backgroundColor={C.line} accessibilityLabel={label} />;
}
