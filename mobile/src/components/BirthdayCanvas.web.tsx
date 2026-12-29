import React, { useEffect, useRef } from 'react';
import { drawBirthday, type Drawing, type Kind, type Layout, type Scene } from '../birthdayGL';

export type CanvasProps = Scene & {
  kind: Kind; layout: Layout; flat?: number;
  /** 風船に映す写真の場所（2枚まで）と、写真がないときの色 */
  photos: string[]; color: string;
  /** 割った場所（数字の枠の中の横の割合）。n が変わるたびに1回割れる */
  pop?: { x: number; n: number }; onReady: () => void;
};

/** 誕生日の日の数字（風船・ろうそく）を描く板。数字の枠より少し広い */
export function BirthdayCanvas({ kind, layout, flat, photos, color, lit, out, wind, active, pop, onReady }: CanvasProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const live = useRef<Drawing | null>(null);
  const scene = useRef<Scene>({ lit, out, wind, active });
  scene.current = { lit, out, wind, active };
  const ready = useRef(onReady);
  ready.current = onReady;
  const key = photos.join(' '), form = JSON.stringify(layout);
  useEffect(() => {
    // 数字の形の計算に少しかかるので、画面が出てから始める。canvas は1回しか使えないので、毎回新しく作る
    const box = ref.current?.parentElement;
    if (!box) return;
    let cv: HTMLCanvasElement | null = null;
    const wait = setTimeout(() => {
      cv = document.createElement('canvas');
      cv.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none';
      box.appendChild(cv);
      live.current = drawBirthday(cv, { kind, layout: JSON.parse(form), flat, photos: key ? key.split(' ') : [], color, onReady: () => ready.current() }, scene.current);
    }, 60);
    return () => { clearTimeout(wait); live.current?.stop(); live.current = null; cv?.remove(); };
  }, [kind, form, flat, key, color]);
  useEffect(() => { live.current?.set({ lit, out, wind, active }); }, [lit, out, wind, active]);
  useEffect(() => { if (pop) live.current?.pop(pop.x); }, [pop]);
  return <span ref={ref} aria-hidden />;
}
