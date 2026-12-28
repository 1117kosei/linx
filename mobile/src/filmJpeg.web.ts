import type * as Native from './filmJpeg';
import { develop } from './filmColor';

/** 写真1枚をフィルムの色にした JPEG（Web版。canvas で1点ずつ計算する） */
export const filmBytes: typeof Native.filmBytes = async (uri) => {
  const url = URL.createObjectURL(await (await fetch(uri)).blob());
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const el = document.createElement('canvas');
    el.width = img.naturalWidth;
    el.height = img.naturalHeight;
    const c = el.getContext('2d', { willReadFrequently: true })!;
    c.drawImage(img, 0, 0);
    const px = c.getImageData(0, 0, el.width, el.height);
    develop(px.data, el.width);
    c.putImageData(px, 0, 0);
    const blob = await new Promise<Blob>((ok, no) => el.toBlob((b) => (b ? ok(b) : no(new Error('film'))), 'image/jpeg', 0.7));
    return await blob.arrayBuffer();
  } finally { URL.revokeObjectURL(url); }
};

export const filmUri: typeof Native.filmUri = async (src) =>
  URL.createObjectURL(new Blob([await filmBytes(typeof src === 'object' ? src.uri : String(src))], { type: 'image/jpeg' }));
