import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, PixelRatio, StyleSheet, View } from 'react-native';
import { Canvas, Picture, Skia, type SkImage, type SkPicture } from '@shopify/react-native-skia';
import { type GlassMark, POP, swell, WAVE, waveAt } from '../glassField';
import { copySheets, makeGlass, type Photos } from '../glassSkia';
import { localUri } from '../localPhoto';
import { type MarksProps, PlainMarks, useLanded } from './PlainMarks';

export { type Mark, sticking } from './PlainMarks';

const open = async (uri: string) => {
  const data = await Skia.Data.fromURI(uri), image = Skia.Image.MakeImageFromEncoded(data);
  if (!image) throw new Error('photo');
  return image;
};
const loaded = new Map<string, Promise<SkImage>>();
const load = async (src: Parameters<typeof localUri>[0]) => {
  const uri = await localUri(src);
  let p = loaded.get(uri);
  if (!p) {
    p = open(uri);
    p.catch(() => loaded.delete(uri));
    loaded.set(uri, p);
    if (loaded.size > 30) loaded.delete(loaded.keys().next().value!);
  }
  return p;
};
let glass: Promise<ReturnType<typeof makeGlass>> | undefined;
const start = () => (glass ??= localUri(require('../../assets/glass-digits.png')).then(open).then((im) => makeGlass(Skia, im)));
/** 「視差効果を減らす」の設定 */
let calm = false;
AccessibilityInfo.isReduceMotionEnabled().then((v) => { calm = v; }).catch(() => {});
AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => { calm = v; });

/** 写真の上の誕生日の数字（ガラス）。スマホアプリ版。Web版は BirthMarks.web.tsx。描けないスマホでは、透ける白い数字にする */
export function BirthMarks(props: MarksProps) {
  const { marks, w, h, still, sheets } = props;
  const [plain, setPlain] = useState(false);
  const [picture, setPicture] = useState<SkPicture | null>(null);
  const live = useRef({ marks, photos: null as Photos | null, draw: null as ReturnType<typeof makeGlass> | null, wave: null as { x: number; y: number; t0: number } | null, born: new Map<string, number>(), raf: 0 });
  live.current.marks = marks;

  const paint = useCallback(() => {
    const s = live.current;
    cancelAnimationFrame(s.raf);
    const frame = () => {
      if (!s.photos || !s.draw) return;
      const now = performance.now() / 1000;
      let more = false;
      const list = s.marks.map((m): GlassMark => {
        const t = now - (s.born.get(m.key) ?? -POP);
        if (t < POP) more = true;
        return { ...m, scale: t < POP ? swell(t) : 1 };
      });
      const t = s.wave ? now - s.wave.t0 : 0;
      if (t > WAVE) s.wave = null;
      const wave = s.wave && waveAt(s.wave.x, s.wave.y, Math.max(0, t));
      if (wave) more = true;
      try {
        const rec = Skia.PictureRecorder();
        s.draw(rec.beginRecording(Skia.XYWHRect(0, 0, s.photos.w, s.photos.h)), s.photos, list, PixelRatio.get(), wave);
        setPicture(rec.finishRecordingAsPicture());
      } catch { setPlain(true); return; }
      if (more) s.raf = requestAnimationFrame(frame);
    };
    s.raf = requestAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (plain) return;
    let on = true;
    Promise.all([start(), copySheets(Skia, sheets, load, w, h, Math.min(2, PixelRatio.get()))]).then(([draw, photos]) => {
      if (!on || !photos) return;
      const s = live.current;
      // 写真を待っている間に貼られた分は、ここから動かしはじめる
      if (!s.photos) { const now = performance.now() / 1000; s.born.forEach((_, k) => s.born.set(k, now)); if (s.wave) s.wave.t0 = now; }
      s.photos = photos;
      s.draw = draw;
      paint();
    }).catch(() => { if (on) setPlain(true); });
    return () => { on = false; };
  }, [w, h, plain, paint, sheets]);

  // 新しくついた数字と、押して動いた数字はふくらませる。貼った所からは波紋を広げる
  useLanded(marks, still, useCallback((moved, at) => {
    if (!calm) {
      const s = live.current, now = performance.now() / 1000;
      moved.forEach((m) => s.born.set(m.key, now));
      if (at) s.wave = { x: at.x, y: at.y, t0: now };
    }
    paint();
  }, [paint]));
  useEffect(() => { const s = live.current; return () => cancelAnimationFrame(s.raf); }, []);

  if (plain) return <PlainMarks {...props} />;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {picture && <Canvas style={{ width: w, height: h }} colorSpace="srgb"><Picture picture={picture} /></Canvas>}
    </View>
  );
}
