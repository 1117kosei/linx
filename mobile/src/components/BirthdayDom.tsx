'use dom';
import React from 'react';
import type { DOMProps } from 'expo/dom';
import { BirthdayCanvas, type CanvasProps } from './BirthdayCanvas.web';

/** スマホアプリ版の誕生日の数字の中身。アプリの中の小さなブラウザで、Web版と同じものを描く（BirthdayCanvas.tsx から使う） */
export default function BirthdayDom({ onReady, ...rest }: Omit<CanvasProps, 'onReady'> & { onReady: () => Promise<void>; dom?: DOMProps }) {
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'transparent' }}>
      <style>{'html,body,#root{background:transparent!important;margin:0}'}</style>
      <BirthdayCanvas {...rest} foil={false} onReady={() => { onReady().catch(() => {}); }} />
    </div>
  );
}
