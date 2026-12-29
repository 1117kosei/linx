import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { uid } from '../data';
import { filmBytes } from '../filmJpeg';
import { call, sb } from './supabase';

const WEEK = 7 * 24 * 3600;
const urls = new Map<string, { url: string; until: number }>();

/** 写真は非公開なので、見る権利のある人だけが作れる期限つきのURLで表示する */
export async function loadUrls(paths: (string | null | undefined)[]) {
  const need = [...new Set(paths)].filter((p): p is string => !!p && (urls.get(p)?.until ?? 0) < Date.now());
  for (let i = 0; i < need.length; i += 200) {
    const { data } = await sb.storage.from('photos').createSignedUrls(need.slice(i, i + 200), WEEK);
    data?.forEach((d) => { if (d.path && d.signedUrl) urls.set(d.path, { url: d.signedUrl, until: Date.now() + (WEEK - 3600) * 1000 }); });
  }
}
export const urlOf = (path: string | null | undefined) => (path ? urls.get(path)?.url : undefined);

const TRASH = 'linx.trash';
/** 写っている全員が消した投稿の写真を、置き場所からも消す。途中で切れたら、次に開いたときに続きをやる */
export async function emptyTrash(force = false) {
  if (!force && !localStorage.getItem(TRASH)) return;
  localStorage.setItem(TRASH, '1');
  const names = await call<string[]>('photo_trash');
  if (names.length) {
    const { data, error } = await sb.storage.from('photos').remove(names);
    if (error || data.length < names.length) return;
  }
  localStorage.removeItem(TRASH);
}

/** 写真のファイルを、置き場所から消す（アカウントを消すとき）。1枚でも残ったら失敗にする */
export async function removeAll(names: string[]) {
  for (let i = 0; i < names.length; i += 100) {
    const { error } = await sb.storage.from('photos').remove(names.slice(i, i + 100));
    if (error) throw error;
  }
}

/** 送る前に小さくする（1枚200KBくらい） */
async function shrink(uri: string, width: number, ratio?: number) {
  let image = await ImageManipulator.manipulate(uri).renderAsync();
  if (ratio) {
    // 撮る画面の枠（まん中を ratio の形で見せている）からはみ出た部分は、写真にも入れない
    const w = Math.min(image.width, Math.round(image.height * ratio)), h = Math.min(image.height, Math.round(image.width / ratio));
    if (w < image.width || h < image.height) {
      image = await ImageManipulator.manipulate(image).crop({ originX: Math.floor((image.width - w) / 2), originY: Math.floor((image.height - h) / 2), width: w, height: h }).renderAsync();
    }
  }
  const small = image.width > width ? await ImageManipulator.manipulate(image).resize({ width }).renderAsync() : image;
  return (await small.saveAsync({ compress: 0.7, format: SaveFormat.JPEG })).uri;
}
async function put(folder: string, body: ArrayBuffer) {
  const path = `${folder}/${uid()}.jpg`;
  const { error } = await sb.storage.from('photos').upload(path, body, { contentType: 'image/jpeg' });
  if (error) throw error;
  return path;
}
const bytes = async (uri: string) => (await fetch(uri)).arrayBuffer();

/** 置いた写真を、サーバーの中の係に見てもらう。性的な写真なら 'stopped_photo' で止める。
 *  係が止まっている・遅いときは待たずに進む（係があとから見て、だめなら消す） */
async function checkPhotos(names: string[]) {
  const stop = new AbortController();
  const t = setTimeout(() => stop.abort(), 8000);
  try {
    const { data } = await sb.functions.invoke<{ name: string; ok: boolean }[]>('photo-check', { body: { names }, signal: stop.signal });
    if (Array.isArray(data) && data.some((d) => d.ok === false)) throw new Error('stopped_photo');
  } finally {
    clearTimeout(t);
  }
}
/** checkPhotos で止まった写真か */
export const stopped = (e: unknown) => (e as Error)?.message === 'stopped_photo';

export async function upload(folder: string, uri: string, width: number, ratio?: number) {
  const path = await put(folder, await bytes(await shrink(uri, width, ratio)));
  await checkPhotos([path]);
  return path;
}

/** リンクで撮った写真。あとで全員にフィルムの色をかけられるように、色をかけた1枚も送っておく。そちらが作れなくても、もとの写真だけで進める */
export async function uploadShot(folder: string, uri: string, width: number, ratio: number) {
  const small = await shrink(uri, width, ratio);
  const [path, film] = await Promise.all([
    bytes(small).then((b) => put(folder, b)),
    filmBytes(small).then((b) => put(folder, b)).catch(() => null),
  ]);
  await checkPhotos(film ? [path, film] : [path]);
  return { path, film };
}
