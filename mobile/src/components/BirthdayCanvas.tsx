import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { BOX, type Tear } from '../birthdayGL';
import BirthdayDom from './BirthdayDom';
import type { CanvasProps } from './BirthdayCanvas.web';
import FoilDom, { type Go } from './FoilDom';
import { Film } from './Front';

const CLEAR = { scrollEnabled: false, style: { flex: 1, backgroundColor: 'transparent' }, containerStyle: { backgroundColor: 'transparent' } } as const;

/** スマホアプリ版。小さなブラウザからはスマホの中の写真を読めないので、小さくして中身ごと渡す。Web版は BirthdayCanvas.web.tsx */
export function BirthdayCanvas({ photos, onReady, frame, onTorn, ...rest }: CanvasProps) {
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

  // 割れた膜は数字の枠の外まで飛ぶので、アプリ全体に重ねた別の板に描く。割れる → 場所を知らせる → 膜が出る → こちらの風船を消す
  const [shown, setShown] = useState(false); // 風船が描けてから、膜の用意をする
  const [far, setFar] = useState(false);
  const [go, setGo] = useState<Go>();
  const [hide, setHide] = useState(0);
  const screen = useRef<React.ComponentRef<typeof View>>(null);
  const live = useRef({ onReady, frame, onTorn });
  live.current = { onReady, frame, onTorn };
  const on = useRef({
    ready: async () => { setShown(true); live.current.onReady(); },
    film: async (v: boolean) => setFar(v),
    tear: async (at: Tear) => {
      const box = await live.current.frame?.();
      if (!box || !screen.current) return;
      screen.current.measureInWindow((x, y) => setGo((g) => ({ ...at, left: box.x - x, top: box.y - y, unit: box.w / BOX, n: (g?.n ?? 0) + 1 })));
    },
    start: async () => { setHide((n) => n + 1); live.current.onTorn?.(); },
  }).current;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <BirthdayDom {...rest} photos={small} far={far} hide={hide} onTear={on.tear} onReady={on.ready} dom={CLEAR} />
      {rest.kind === 'balloon' && shown && (
        <Film>
          <View ref={screen} collapsable={false} pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <FoilDom layout={rest.layout} photos={small} color={rest.color} go={go} onReady={on.film} onStart={on.start} dom={CLEAR} />
          </View>
        </Film>
      )}
    </View>
  );
}
