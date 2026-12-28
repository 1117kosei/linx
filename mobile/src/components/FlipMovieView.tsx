import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { uid, type Photo, type Post } from '../data';
import { localUri } from '../localPhoto';
import { srcOf } from './Neon';
import FlipMovieDom from './FlipMovieDom';

/** 動画を作る画面（FlipMovieDom）からは、スマホの中のファイルを読めないので、中身ごと渡す */
async function packed(photo: Photo): Promise<Photo> {
  if (photo.kind === 'composite') return { ...photo, parts: await Promise.all(photo.parts.map(packed)) };
  const src = srcOf(photo);
  if (!src) return photo;
  const uri = await localUri(src);
  if (/^https:/.test(uri)) return { kind: 'uri', uri };
  const image = await ImageManipulator.manipulate(uri).renderAsync();
  const small = image.width > 1080 ? await ImageManipulator.manipulate(image).resize({ width: 1080 }).renderAsync() : image;
  const { base64 } = await small.saveAsync({ compress: 0.8, format: SaveFormat.JPEG, base64: true });
  return { kind: 'uri', uri: `data:image/jpeg;base64,${base64}` };
}

/** 裏返る動画（スマホアプリ版）。canvas と録画はブラウザの部品なので、アプリの中の小さなブラウザで Web版と同じものを動かす。できたら onFile にファイルの場所を渡す */
export function FlipMovieView({ post, names, onFile, onFail }: { post: Post; names: string; onFile: (uri: string) => void; onFail: () => void }) {
  const [ready, setReady] = useState<Post | null>(null);
  const first = useRef(post);
  const live = useRef({ onFile, onFail });
  Object.assign(live.current, { onFile, onFail });
  const out = useRef<File | null>(null);
  const over = useRef(false);
  useEffect(() => {
    over.current = false;
    const p = first.current;
    (async () => {
      const [photo, back] = await Promise.all([packed(p.photo), p.back && packed(p.back)]);
      if (!over.current) setReady({ ...p, photo, back });
    })().catch(() => { if (!over.current) live.current.onFail(); });
    return () => { over.current = true; };
  }, []);
  // 動画は大きいので、少しずつ受け取って書き足す
  const onPart = useRef(async (part: string, i: number, last: boolean, ext: string) => {
    if (over.current) return;
    try {
      if (i === 0) {
        out.current = new File(Paths.cache, `linx-${uid()}.${ext}`);
        out.current.create();
      }
      const f = out.current!;
      f.write(part, { encoding: 'base64', append: true });
      if (last) live.current.onFile(f.uri);
    } catch { live.current.onFail(); }
  }).current;
  const onBad = useRef(async () => { if (!over.current) live.current.onFail(); }).current;
  // 描き直すたびに写真の中身を渡し直さないように、1回だけ作る
  const movie = useMemo(() => ready && <FlipMovieDom post={ready} names={names} onPart={onPart} onBad={onBad} dom={{ scrollEnabled: false, style: { flex: 1 } }} />,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ready]);
  return <View style={StyleSheet.absoluteFill}>{movie}</View>;
}
