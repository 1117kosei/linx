import { useEffect, useState } from 'react';
import type { Photo } from './data';
import { srcOf } from './components/Neon';
import { filmUri } from './filmJpeg';

async function filmed(photo: Photo): Promise<Photo> {
  if (photo.kind === 'composite') return { ...photo, parts: await Promise.all(photo.parts.map(filmed)) };
  const src = srcOf(photo);
  return src ? { kind: 'uri', uri: await filmUri(src) } : photo;
}

/** 見本データ版で使う: 並んだ写真を、on の間だけ全部フィルムの色にして見せる */
export function useFilm(photo: Photo | null, on: boolean) {
  const [made, setMade] = useState<{ from: Photo; photo: Photo } | null>(null);
  const need = on && !!photo && made?.from !== photo;
  useEffect(() => {
    if (!need || !photo) return;
    let off = false;
    filmed(photo).catch(() => photo).then((p) => { if (!off) setMade({ from: photo, photo: p }); });
    return () => { off = true; };
  }, [need, photo]);
  return { shown: on && made && made.from === photo ? made.photo : photo, busy: need };
}
