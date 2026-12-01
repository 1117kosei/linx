import * as Haptics from 'expo-haptics';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { Platform } from 'react-native';

/** 振動。Web では何もしない */
const safe = (p: () => Promise<void>) => {
  if (Platform.OS === 'web') return;
  p().catch(() => {});
};

export const fx = {
  tap: () => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  /** 輪がカチッとはまる: 短く2回 → 成功 */
  snap: () => {
    safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Rigid));
    setTimeout(() => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)), 90);
    setTimeout(() => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)), 220);
  },
  pop: () => {
    safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium));
    setTimeout(() => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Rigid)), 80);
  },
};

/** Linx のチャイム「カ・チ・リーン」。人数が多いほど和音が増える */
const SOURCES = {
  1: require('../assets/sounds/chime-1.wav'),
  2: require('../assets/sounds/chime-2.wav'),
  4: require('../assets/sounds/chime-4.wav'),
} as const;
const players: Partial<Record<1 | 2 | 4, AudioPlayer>> = {};
let modeSet = false;

export function chime(people = 1) {
  try {
    if (!modeSet) {
      modeSet = true;
      setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
    }
    const k: 1 | 2 | 4 = people >= 3 ? 4 : people === 2 ? 2 : 1;
    const p = players[k] ?? (players[k] = createAudioPlayer(SOURCES[k]));
    p.seekTo(0).catch(() => {});
    p.play();
  } catch {
    // 音が鳴らせない環境では何もしない
  }
}
