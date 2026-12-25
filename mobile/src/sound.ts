import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { SOUNDS, type Sound } from './sounds';

const players: Partial<Record<Sound, AudioPlayer>> = {};
let modeSet = false;

/** 音を鳴らす（スマホアプリ版。Web版は sound.web.ts）。wait = 何ミリ秒あとに鳴らすか。マイナスなら、そのぶん音の頭を飛ばしてすぐ鳴らす */
export function play(name: Sound, wait = 0) {
  if (wait > 0) { setTimeout(() => play(name), wait); return; }
  try {
    if (!modeSet) {
      modeSet = true;
      setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
    }
    const p = players[name] ?? (players[name] = createAudioPlayer(SOUNDS[name]));
    p.seekTo(Math.max(0, -wait) / 1000).catch(() => {});
    p.play();
  } catch {
    // 音が鳴らせない環境では何もしない
  }
}
