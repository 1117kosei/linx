'use dom';
import React from 'react';
import type { DOMProps } from 'expo/dom';
import type { Tear } from '../birthdayGL';
import { BirthdayCanvas, type CanvasProps } from './BirthdayCanvas.web';

/** スマホアプリ版の誕生日の数字の中身。アプリの中の小さなブラウザで、Web版と同じものを描く（BirthdayCanvas.tsx から使う） */
export default function BirthdayDom({ onReady, onTear, far, ...rest }: Omit<CanvasProps, 'onReady' | 'onTear'> & { onReady: () => Promise<void>; onTear: (at: Tear) => Promise<void>; /** 膜を描く板（FoilDom.tsx）の用意ができている */ far: boolean; dom?: DOMProps }) {
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'transparent' }}>
      <style>{'html,body,#root{background:transparent!important;margin:0}'}</style>
      <BirthdayCanvas {...rest} foil={false} onTear={far ? (at) => { onTear(at).catch(() => {}); } : undefined} onReady={() => { onReady().catch(() => {}); }} />
    </div>
  );
}
