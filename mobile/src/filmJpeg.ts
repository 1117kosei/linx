import { Skia } from '@shopify/react-native-skia';
import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { uid } from './data';
import { filmImage } from './filmShader';
import { localUri } from './localPhoto';

/** 写真1枚をフィルムの色にした JPEG（スマホアプリ版。Web版は filmJpeg.web.ts） */
export async function filmBytes(uri: string): Promise<ArrayBuffer> {
  const data = await Skia.Data.fromURI(uri);
  const image = Skia.Image.MakeImageFromEncoded(data);
  data.dispose();
  if (!image) throw new Error('film');
  try { return filmImage(Skia, image); } finally { image.dispose(); }
}

/** 画面に見せる用: フィルムの色にした写真の場所。src は写真の場所か、アプリに入っている見本の写真 */
export async function filmUri(src: number | string | { uri: string }): Promise<string> {
  // カメラの写真は大きいので先に小さくする（向きもここでまっすぐになる）
  const image = await ImageManipulator.manipulate(await localUri(src)).renderAsync();
  const small = image.width > 1080 ? await ImageManipulator.manipulate(image).resize({ width: 1080 }).renderAsync() : image;
  const { uri } = await small.saveAsync({ compress: 0.9, format: SaveFormat.JPEG });
  const file = new File(Paths.cache, `film-${uid()}.jpg`);
  file.write(new Uint8Array(await filmBytes(uri)));
  return file.uri;
}
