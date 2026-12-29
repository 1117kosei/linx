import React, { useEffect, useRef } from 'react';
import type { Frame } from './BirthdayNumber';
import { drawBirthday, type Drawing, type Kind, type Layout, type Scene, type Tear } from '../birthdayGL';

export type CanvasProps = Scene & {
  kind: Kind; layout: Layout; flat?: number;
  /** 風船に映す写真の場所（2枚まで）と、写真がないときの色 */
  photos: string[]; color: string;
  /** 割った場所（数字の枠の横幅を1とした割合）。n が変わるたびに1回割れる */
  pop?: { x: number; y: number; n: number }; /** 膜が裂けて落ちる割れ方（画面全体に描ける、Web版だけ） */ foil?: boolean; onReady: () => void;
  /** 膜を別の板に描かせるときに、割れた場所を知らせる先。hide が変わったら、こちらの風船を消す（スマホアプリ版だけ） */
  onTear?: (at: Tear) => void; hide?: number; /** 数字の枠の、画面の中の場所 */ frame?: () => Promise<Frame>; /** 別の板に膜が出た */ onTorn?: () => void;
};

/** 誕生日の日の数字（風船・ろうそく）を描く板。数字の枠より少し広い */
export function BirthdayCanvas({ kind, layout, flat, photos, color, lit, out, wind, active, pop, foil = true, onReady, onTear, hide }: CanvasProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const live = useRef<Drawing | null>(null);
  const scene = useRef<Scene>({ lit, out, wind, active });
  scene.current = { lit, out, wind, active };
  const ready = useRef(onReady);
  ready.current = onReady;
  const tear = useRef(onTear);
  tear.current = onTear;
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
      live.current = drawBirthday(cv, { kind, layout: JSON.parse(form), flat, photos: key ? key.split(' ') : [], color, foil, tear: () => tear.current, onReady: () => ready.current() }, scene.current);
    }, 60);
    return () => { clearTimeout(wait); live.current?.stop(); live.current = null; cv?.remove(); };
  }, [kind, form, flat, key, color, foil]);
  useEffect(() => { live.current?.set({ lit, out, wind, active }); }, [lit, out, wind, active]);
  useEffect(() => { if (pop) live.current?.pop(pop.x, pop.y); }, [pop]);
  useEffect(() => { if (hide) live.current?.hide(); }, [hide]);
  return <span ref={ref} aria-hidden />;
}
