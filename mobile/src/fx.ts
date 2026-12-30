import * as Haptics from 'expo-haptics';
import { play } from './sound';
import { Platform } from 'react-native';

/** 振動。Web では何もしない */
const safe = (p: () => Promise<void>) => {
  if (Platform.OS === 'web') return;
  p().catch(() => {});
};

/** flip.wav の頭から「バサッ」までの時間（ミリ秒） */
const FLIP_TAP = 520;

export const fx = {
  tap: () => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  /** 輪がカチッとはまる: 短く2回 → 成功 */
  snap: () => {
    safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Rigid));
    setTimeout(() => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)), 90);
    setTimeout(() => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)), 220);
  },
  /** 3・2・1 のカウント */
  tick: () => { fx.tap(); play('tick'); },
  /** 撮った瞬間。スマホアプリ版はカメラが自分で音を出すので、Web版だけ鳴らす */
  shutter: () => { if (Platform.OS === 'web') play('shutter'); },
  /** 裏から表に戻す。ms = 裏返り終わるまでの時間（置いた「バサッ」が着いた瞬間に合うように鳴らす。指でほとんど回してあれば、途中から鳴る） */
  flip: (ms: number) => play('flip', ms - FLIP_TAP),
  /** 裏のネオンがつく（蛍光灯がつきそうにチカチカして「ジーッ」とつく） */
  neon: () => play('neon'),
  /** 誕生日の裏のろうそくに火がつく（マッチを「シュッ、ボッ」） */
  match: () => play('match'),
  /** 引っぱって更新 */
  refresh: () => { fx.snap(); play('refresh'); },
  /** 友達の写真にハートや星が届いた */
  heart: () => { fx.pop(); play('heart'); },
  /** チャットを送った */
  sent: () => { fx.tap(); play('sent'); },
  pop: () => {
    safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium));
    setTimeout(() => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Rigid)), 80);
  },
};

/** リンクした瞬間と、遠隔リンクに呼ばれたとき: 磁石みたいに「カチャッ」とくっつく音。人数が多いほど和音が増える */
export function linkSound(people = 1) {
  play(people >= 3 ? 'link4' : people === 2 ? 'link2' : 'link1');
}
