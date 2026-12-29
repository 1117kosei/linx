'use dom';
import React, { useEffect, useRef } from 'react';
import type { DOMProps } from 'expo/dom';
import { birthdayFoil, type Layout } from '../birthdayGL';
import type { Foil } from '../foil';

export type Go = Parameters<Foil['go']>[0] & { n: number };

/** 割れた風船の膜だけを描く、画面全体の透明な板（スマホアプリ版だけ。BirthdayCanvas.tsx から使う） */
export default function FoilDom({ layout, photos, color, go, onReady, onStart }: { layout: Layout; photos: string[]; color: string; /** n が変わるたびに1回割れる */ go?: Go; onReady: (v: boolean) => Promise<void>; onStart: () => Promise<void>; dom?: DOMProps }) {
  const skin = useRef<Foil | null>(null);
  const tell = useRef({ onReady, onStart });
  tell.current = { onReady, onStart };
  const key = JSON.stringify([layout, photos, color]), n = go?.n ?? 0;
  // 裂け方は1回ごとに作る。割れたら、次の分を作っておく
  useEffect(() => {
    let on = true, made: Foil | null = null;
    const wait = setTimeout(async () => {
      const [l, p, c] = JSON.parse(key) as [Layout, string[], string];
      made = await birthdayFoil(l, p, c, () => {}).catch(() => null);
      if (!on) { made?.drop(); return; }
      skin.current = made;
      tell.current.onReady(!!made).catch(() => {});
    }, n ? 1100 : 700);
    return () => { on = false; clearTimeout(wait); if (skin.current === made) skin.current = null; made?.drop(); };
  }, [key, n]);
  // 上の後片づけで捨てられる前に割る
  const last = useRef(0);
  if (go && go.n !== last.current && typeof window !== 'undefined') {
    last.current = go.n;
    const film = skin.current;
    skin.current = null;
    if (film) { film.go(go); queueMicrotask(() => { tell.current.onReady(false).catch(() => {}); tell.current.onStart().catch(() => {}); }); }
  }
  return <style>{'html,body,#root{background:transparent!important;margin:0;overflow:hidden}'}</style>;
}
