import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import BirthdayDom from './BirthdayDom';
import type { CanvasProps } from './BirthdayCanvas.web';

/** スマホアプリ版。小さなブラウザからはスマホの中の写真を読めないので、小さくして中身ごと渡す。Web版は BirthdayCanvas.web.tsx */
export function BirthdayCanvas({ photos, onReady, ...rest }: CanvasProps) {
  const [small, setSmall] = useState<string[]>([]);
  const key = photos.join(' ');
  useEffect(() => {
    let on = true;
    Promise.all((key ? key.split(' ') : []).map(async (uri) => {
      const image = await ImageManipulator.manipulate(uri).resize({ width: 64 }).renderAsync();
      const { base64 } = await image.saveAsync({ compress: 0.8, format: SaveFormat.JPEG, base64: true });
      return `data:image/jpeg;base64,${base64}`;
    })).then((x) => { if (on) setSmall(x); }).catch(() => {}); // 読めなければ、その人の色が映る
    return () => { on = false; };
  }, [key]);
  const ready = useRef(async () => onReady()).current;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <BirthdayDom {...rest} photos={small} onReady={ready} dom={{ scrollEnabled: false, style: { flex: 1, backgroundColor: 'transparent' }, containerStyle: { backgroundColor: 'transparent' } }} />
    </View>
  );
}
