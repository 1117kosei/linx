import { Platform } from 'react-native';
import { SERVER_KEY, SERVER_URL } from '../config';
import { sb } from './supabase';
import { signInApp } from './googleApp';

/** アプリの中のブラウザ（LINE・Instagramなど）。Googleがログインを止めるので、いつものブラウザで開き直してもらう */
export type InApp = 'line' | 'other' | null;
export function inApp(): InApp {
  if (Platform.OS !== 'web') return null;
  const ua = navigator.userAgent;
  if (/\bLine\//i.test(ua)) return 'line';
  return /Instagram|FBAN|FBAV|FB_IAB|Twitter|TikTok|musical_ly|BytedanceWebview|; wv\)/i.test(ua) ? 'other' : null;
}

/** サーバーでGoogleログインがオンになっているときだけボタンを出す */
export async function googleOn(): Promise<boolean> {
  try {
    const r = await fetch(`${SERVER_URL}/auth/v1/settings`, { headers: { apikey: SERVER_KEY } });
    return !!(await r.json()).external?.google;
  } catch {
    return false;
  }
}

/** Googleの画面へ移動する。戻ってくると supabase.ts の detectSessionInUrl がログインを終わらせる。スマホアプリ版は googleApp.ts */
export async function goGoogle() {
  if (Platform.OS !== 'web') return signInApp();
  const { error } = await sb.auth.signInWithOAuth({
    provider: 'google', options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } },
  });
  if (error) throw error;
}

/** Googleから失敗して戻ってきたか（キャンセルしただけなら何も言わない）。URLはきれいにしておく */
export function googleError(): string {
  if (Platform.OS !== 'web') return '';
  const q = new URLSearchParams(location.search), h = new URLSearchParams(location.hash.slice(1));
  const e = q.get('error') ?? h.get('error');
  if (!e) return '';
  history.replaceState(null, '', location.pathname);
  return e === 'access_denied' ? '' : 'Googleでログインできませんでした。もう一度ためすか、メールアドレスで登録してください';
}
