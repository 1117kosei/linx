import React, { useState } from 'react';
import { View } from 'react-native';
import { Input } from './nativecn/Input';
import { Text as UIText } from './nativecn/Text';

export const DAYS = [0, 31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
/** サーバー側（app.profiles.handle）と同じ決まり */
export const HANDLE = /^[a-z0-9._]{3,20}$/;
export const HANDLE_HELP = '英小文字・数字・「.」「_」で3〜20文字';

/** 月と日を数字で入れる。正しい日付になったときだけ値が入る */
export function BirthdayPicker({ value, onChange }: { value: { month: number; day: number } | null; onChange: (v: { month: number; day: number } | null) => void }) {
  const [m, setM] = useState(value ? String(value.month) : '');
  const [d, setD] = useState(value ? String(value.day) : '');
  const day = React.useRef<React.ComponentRef<typeof Input>>(null);
  const set = (mm: string, dd: string) => {
    setM(mm); setD(dd);
    const a = Number(mm), b = Number(dd);
    onChange(a >= 1 && a <= 12 && b >= 1 && b <= DAYS[a] ? { month: a, day: b } : null);
  };
  const num = (t: string) => t.normalize('NFKC').replace(/\D/g, '').slice(0, 2);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View style={{ width: 80 }}><Input value={m} onChangeText={(t) => { const n = num(t); set(n, d); if (n.length === 2) day.current?.focus(); }} keyboardType="number-pad" placeholder="4" accessibilityLabel="誕生日の月" className="text-center" /></View>
      <UIText>月</UIText>
      <View style={{ width: 80 }}><Input ref={day} value={d} onChangeText={(t) => set(m, num(t))} keyboardType="number-pad" placeholder="12" accessibilityLabel="誕生日の日" className="text-center" /></View>
      <UIText>日</UIText>
    </View>
  );
}
