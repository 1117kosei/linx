import { useEffect, useRef } from 'react';
import { File } from 'expo-file-system';
import { getRecordingPermissionsAsync, RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import { BLOW, type Blow } from './blowRule';

export const micGranted = async () => (await getRecordingPermissionsAsync()).granted;

/** Web版は blow.web.ts。スマホでは録音の「音の大きさ」だけを見て、できたファイルはすぐ消す */
export function useBlow(on: boolean, cb: Blow) {
  const live = useRef(cb);
  live.current = cb;
  const mic = useAudioRecorder({ ...RecordingPresets.LOW_QUALITY, isMeteringEnabled: true });
  useEffect(() => {
    if (!on) return;
    let off = false, going = false, tick: ReturnType<typeof setInterval> | undefined;
    const end = async () => {
      off = true;
      clearInterval(tick);
      if (!going) return;
      going = false;
      await mic.stop().catch(() => {});
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
      try { if (mic.uri) new File(mic.uri).delete(); } catch { /* もうない */ }
    };
    (async () => {
      if (!(await requestRecordingPermissionsAsync()).granted) throw new Error('mic');
      if (off) return;
      going = true;
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await mic.prepareToRecordAsync();
      if (off) { going = true; await end(); return; }
      mic.record();
      const rule = BLOW((w) => live.current.onWind(w), () => { end(); live.current.onBlown(); });
      tick = setInterval(() => { const db = mic.getStatus().metering; if (db !== undefined) rule(10 ** (db / 20)); }, 60);
    })().catch(() => { const told = off; end(); if (!told) live.current.onFail(); });
    return () => { end(); };
  }, [on, mic]);
}
