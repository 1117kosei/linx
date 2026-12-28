import { Asset } from 'expo-asset';

/** スマホの中の写真の場所（スマホアプリ版だけ）。見本の写真は、アプリに入っているファイルの場所にする */
export async function localUri(src: number | string | { uri: string }): Promise<string> {
  if (typeof src !== 'number') return typeof src === 'string' ? src : src.uri;
  const a = await Asset.fromModule(src).downloadAsync();
  return a.localUri ?? a.uri;
}
