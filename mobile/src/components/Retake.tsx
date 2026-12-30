import React, { useState } from 'react';
import { View } from 'react-native';
import { fx } from '../fx';
import { Button } from './nativecn/Button';
import { Text as UIText } from './nativecn/Text';
import { Sub } from './ui';

/** 「撮り直す」を押すと、どちらのカメラから撮るかが出て、押したほうからすぐ撮り直す */
export function Retake({ label, disabled, onRetake }: { label: string; disabled?: boolean; onRetake: (innerFirst: boolean) => void }) {
  const [open, setOpen] = useState(false);
  if (!open) return <Button variant="outline" size="lg" disabled={disabled} onPress={() => { fx.tap(); setOpen(true); }}><UIText>{label}</UIText></Button>;
  return (
    <View style={{ gap: 8 }}>
      <Sub style={{ textAlign: 'center', fontSize: 13 }}>どちらから撮り直す？</Sub>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {([[false, '外カメから'], [true, '内カメから']] as const).map(([inner, text]) => (
          <Button key={text} variant="outline" size="lg" className="flex-1" disabled={disabled} onPress={() => { fx.tap(); onRetake(inner); }}><UIText>{text}</UIText></Button>
        ))}
      </View>
    </View>
  );
}
