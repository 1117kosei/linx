/**
 * お試し用の写真（こちらで作った空や街の画像）。
 * 1つの場面に4つの角度があり、一緒に撮った写真は同じ場面の別の角度を使う（同じ時間・同じ空）。
 */
export const SCENES = [
  [require('../assets/photos/s00_0.jpg'), require('../assets/photos/s00_1.jpg'), require('../assets/photos/s00_2.jpg'), require('../assets/photos/s00_3.jpg')],
  [require('../assets/photos/s01_0.jpg'), require('../assets/photos/s01_1.jpg'), require('../assets/photos/s01_2.jpg'), require('../assets/photos/s01_3.jpg')],
  [require('../assets/photos/s02_0.jpg'), require('../assets/photos/s02_1.jpg'), require('../assets/photos/s02_2.jpg'), require('../assets/photos/s02_3.jpg')],
  [require('../assets/photos/s03_0.jpg'), require('../assets/photos/s03_1.jpg'), require('../assets/photos/s03_2.jpg'), require('../assets/photos/s03_3.jpg')],
  [require('../assets/photos/s04_0.jpg'), require('../assets/photos/s04_1.jpg'), require('../assets/photos/s04_2.jpg'), require('../assets/photos/s04_3.jpg')],
  [require('../assets/photos/s05_0.jpg'), require('../assets/photos/s05_1.jpg'), require('../assets/photos/s05_2.jpg'), require('../assets/photos/s05_3.jpg')],
  [require('../assets/photos/s06_0.jpg'), require('../assets/photos/s06_1.jpg'), require('../assets/photos/s06_2.jpg'), require('../assets/photos/s06_3.jpg')],
  [require('../assets/photos/s07_0.jpg'), require('../assets/photos/s07_1.jpg'), require('../assets/photos/s07_2.jpg'), require('../assets/photos/s07_3.jpg')],
  [require('../assets/photos/s08_0.jpg'), require('../assets/photos/s08_1.jpg'), require('../assets/photos/s08_2.jpg'), require('../assets/photos/s08_3.jpg')],
  [require('../assets/photos/s09_0.jpg'), require('../assets/photos/s09_1.jpg'), require('../assets/photos/s09_2.jpg'), require('../assets/photos/s09_3.jpg')],
  [require('../assets/photos/s11_0.jpg'), require('../assets/photos/s11_1.jpg'), require('../assets/photos/s11_2.jpg'), require('../assets/photos/s11_3.jpg')],
];

/** seed の十の位が場面、一の位が角度 */
export const samplePhoto = (seed: number) => SCENES[Math.floor(seed / 10) % SCENES.length][seed % 10 % 4];

/** お試し用の顔（内カメで撮った写真のかわりの絵）。人ごとにいつも同じ顔 */
const FACES = [
  require('../assets/photos/face_0.jpg'), require('../assets/photos/face_1.jpg'), require('../assets/photos/face_2.jpg'),
  require('../assets/photos/face_3.jpg'), require('../assets/photos/face_4.jpg'), require('../assets/photos/face_5.jpg'),
];
export const sampleFace = (i: number) => FACES[i % FACES.length];
/** 通知の見本（PushIntro）の、ロック画面の写真 */
export const SAMPLE_WALL = require('../assets/photos/s04_0.jpg');
