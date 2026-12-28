'use dom';
import React from 'react';
import type { DOMProps } from 'expo/dom';
import type { Post } from '../data';
import { FlipMovieView } from './FlipMovieView.web';

/** 1回に渡す大きさ（3の倍数にすると、base64 をそのままつなげられる） */
const PART = 3 * 128 * 1024;
const base64 = (b: Blob) => new Promise<string>((ok, no) => {
  const r = new FileReader();
  r.onload = () => ok((r.result as string).split(',')[1] ?? '');
  r.onerror = () => no(r.error);
  r.readAsDataURL(b);
});

/** スマホアプリ版の「裏返る動画」の中身。ここだけアプリの中の小さなブラウザで動く（FlipMovieView.tsx から使う） */
export default function FlipMovieDom({ post, names, onPart, onBad }: {
  post: Post; names: string; onPart: (part: string, i: number, last: boolean, ext: string) => Promise<void>; onBad: () => Promise<void>; dom?: DOMProps;
}) {
  const send = async (f: File) => {
    const ext = f.name.split('.').pop()!;
    for (let at = 0, i = 0; at < f.size; at += PART, i++) await onPart(await base64(f.slice(at, at + PART)), i, at + PART >= f.size, ext);
  };
  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <FlipMovieView post={post} names={names} onFile={(f) => { send(f).catch(onBad); }} onFail={onBad} />
    </div>
  );
}
