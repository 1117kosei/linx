/** 音のファイル */
export const SOUNDS = {
  chime1: require('../assets/sounds/chime-1.wav'),
  chime2: require('../assets/sounds/chime-2.wav'),
  chime4: require('../assets/sounds/chime-4.wav'),
  flip: require('../assets/sounds/flip.wav'),
  neon: require('../assets/sounds/neon-on.wav'),
  refresh: require('../assets/sounds/refresh.wav'),
  heart: require('../assets/sounds/heart.wav'),
  sent: require('../assets/sounds/sent.wav'),
  tick: require('../assets/sounds/tick.wav'),
  shutter: require('../assets/sounds/shutter.wav'),
} as const;
export type Sound = keyof typeof SOUNDS;
