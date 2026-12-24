import 'expo-sqlite/localStorage/install';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import { SERVER_KEY, SERVER_URL } from '../config';

/** サーバーの場所が書いてあれば本物、なければ見本データで動く */
export const LIVE = !!(SERVER_URL && SERVER_KEY);

/** LIVE のときだけ使う */
export const sb = LIVE
  ? createClient(SERVER_URL, SERVER_KEY, { auth: { storage: localStorage, persistSession: true, autoRefreshToken: true,
    // Web版では、Googleから戻ってきたときにURLの合図を受け取ってログインを終わらせる
    flowType: 'pkce', detectSessionInUrl: Platform.OS === 'web' } })
  : (null as never);

if (LIVE && Platform.OS !== 'web') {
  AppState.addEventListener('change', (s) => { if (s === 'active') sb.auth.startAutoRefresh(); else sb.auth.stopAutoRefresh(); });
}

/** サーバーの関数を呼ぶ。失敗したら Error（message はサーバーの短い合図、つながらないときは 'offline'） */
export async function call<T = void>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await sb.rpc(fn, args);
  if (error) throw new Error(error.code ? error.message : 'offline');
  return data as T;
}
