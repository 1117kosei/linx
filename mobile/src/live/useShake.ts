import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { Accelerometer } from 'expo-sensors';

type Motion = { requestPermission?: () => Promise<string> };
/** iPhoneのブラウザは、ボタンを押したときに許可をもらわないと振ったことがわからない */
export async function askMotion(): Promise<boolean> {
  if (Platform.OS !== 'web') return true;
  const M = (globalThis as { DeviceMotionEvent?: Motion }).DeviceMotionEvent;
  if (!M) return false;
  if (!M.requestPermission) return true;
  try { return (await M.requestPermission()) === 'granted'; } catch { return false; }
}

/** on の間、スマホを振ると f を呼ぶ（0.8秒に1回まで） */
export function useShake(on: boolean, f: () => void) {
  const cb = useRef(f);
  cb.current = f;
  useEffect(() => {
    if (!on) return;
    let last = 0;
    const hit = (g: number) => { const now = Date.now(); if (g > 1.9 && now - last > 800) { last = now; cb.current(); } };
    if (Platform.OS === 'web') {
      const h = (e: DeviceMotionEvent) => { const a = e.accelerationIncludingGravity; if (a) hit(Math.hypot(a.x ?? 0, a.y ?? 0, a.z ?? 0) / 9.81); };
      window.addEventListener('devicemotion', h);
      return () => window.removeEventListener('devicemotion', h);
    }
    Accelerometer.setUpdateInterval(60);
    const sub = Accelerometer.addListener(({ x, y, z }) => hit(Math.hypot(x, y, z)));
    return () => sub.remove();
  }, [on]);
}
