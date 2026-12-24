import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { uid } from '../data';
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

/** 小さくしてから送る（1枚200KBくらい） */
export async function upload(folder: string, uri: string, width: number) {
  const image = await ImageManipulator.manipulate(uri).renderAsync();
  const small = image.width > width ? await ImageManipulator.manipulate(image).resize({ width }).renderAsync() : image;
  const out = await small.saveAsync({ compress: 0.7, format: SaveFormat.JPEG });
  const path = `${folder}/${uid()}.jpg`;
  const body = await (await fetch(out.uri)).arrayBuffer();
  const { error } = await sb.storage.from('photos').upload(path, body, { contentType: 'image/jpeg' });
  if (error) throw error;
  return path;
}
