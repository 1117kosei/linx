import { setAudioModeAsync } from 'expo-audio';
import { ownMode } from '../sound';

/** 通話の間は、マイクを使いながら、声を耳もとではなくスピーカーから出す。終わったら効果音だけのときに戻す */
export const callAudio = (on: boolean) => {
  ownMode();
  setAudioModeAsync({ playsInSilentMode: true, allowsRecording: on, shouldRouteThroughEarpiece: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
};
