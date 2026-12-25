import * as Haptics from 'expo-haptics';
import { play } from './sound';
import { Platform } from 'react-native';

/** 振動。Web では何もしない */
const safe = (p: () => Promise<void>) => {
  if (Platform.OS === 'web') return;
  p().catch(() => {});
};

/** flip.wav の頭から「パン」までの時間（ミリ秒） */
const FLIP_TAP = 130;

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
  /** 裏返す。ms = 裏返り終わるまでの時間（置いた「パン」が着いた瞬間に合うように鳴らす） */
  flip: (ms: number) => play('flip', Math.max(0, ms - FLIP_TAP)),
  /** 裏のネオンがつく（昔のテレビの砂嵐みたいな「ざざー」） */
  neon: () => play('neon'),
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

/** リンクした瞬間: 磁石みたいに「カチャッ」とくっつく音。人数が多いほど和音が増える */
export function linkSound(people = 1) {
  play(people >= 3 ? 'link4' : people === 2 ? 'link2' : 'link1');
}

/** 遠隔リンクに呼ばれているときの着信音「カ・チ・リーン」 */
export const ring = () => play('ring');
