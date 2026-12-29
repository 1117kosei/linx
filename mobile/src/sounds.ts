/** 音のファイル */
export const SOUNDS = {
  link1: require('../assets/sounds/link-1.wav'),
  link2: require('../assets/sounds/link-2.wav'),
  link4: require('../assets/sounds/link-4.wav'),
  flip: require('../assets/sounds/flip.wav'),
  neon: require('../assets/sounds/neon-on.wav'),
  match: require('../assets/sounds/match.wav'),
  refresh: require('../assets/sounds/refresh.wav'),
  heart: require('../assets/sounds/heart.wav'),
  sent: require('../assets/sounds/sent.wav'),
  tick: require('../assets/sounds/tick.wav'),
  shutter: require('../assets/sounds/shutter.wav'),
} as const;
export type Sound = keyof typeof SOUNDS;
