import React from 'react';
import Svg, { Circle, Path } from 'react-native-svg';
import { C } from '../theme';
import { fx } from '../fx';
import { Button } from './nativecn/Button';
import { View } from 'react-native';

export const ICON = { stroke: C.ink, strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };

/** ヘッダーの丸い枠つきアイコンボタン（NativeCN Button outline）。dot で右上に赤い点 */
export function IconBtn({ label, onPress, children, dot }: { label: string; onPress: () => void; children: React.ReactNode; dot?: boolean }) {
  return (
    <View>
      <Button variant="outline" size="icon" className="bg-card" onPress={() => { fx.tap(); onPress(); }} accessibilityLabel={label}>
        <Svg width={22} height={22} viewBox="0 0 24 24">{children}</Svg>
      </Button>
      {dot && <View pointerEvents="none" style={{ position: 'absolute', top: 6, right: 7, width: 9, height: 9, borderRadius: 5, backgroundColor: '#ff4d5e', borderWidth: 1.5, borderColor: C.bg }} />}
    </View>
  );
}

export const AddFriendGlyph = ({ color = C.ink }: { color?: string }) => (
  <><Circle cx={10} cy={8} r={3.5} {...ICON} stroke={color} /><Path d="M3.5 19c.8-3.4 3.4-5 6.5-5s5.7 1.6 6.5 5M18.5 8v6M15.5 11h6" {...ICON} stroke={color} /></>
);
export const BellGlyph = ({ color = C.ink }: { color?: string }) => (
  <><Path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" {...ICON} stroke={color} /><Path d="M10 20.5a2 2 0 0 0 4 0" {...ICON} stroke={color} /></>
);
