import * as Crypto from 'expo-crypto';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { sb } from './supabase';

// ログインの合言葉を安全に作る部品（Web Crypto）が React Native にはないので、足しておく。ないと Supabase は弱い作り方に切りかえてしまう
const g = globalThis as unknown as { crypto?: { getRandomValues?: unknown; subtle?: unknown } };
g.crypto ??= {};
g.crypto.getRandomValues ??= Crypto.getRandomValues;
g.crypto.subtle ??= { digest: (_: string, data: BufferSource) => Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, data) };

/**
 * Googleでログイン（スマホアプリ版）。アプリの上にGoogleの画面を開き、終わると linx://auth（Expo Go では exp://…/--/auth）で戻ってくる。
 * 戻り先は Supabase の Authentication → URL Configuration → Redirect URLs に入れておく（mobile/README.md）
 */
export async function signInApp(): Promise<void> {
  const redirectTo = Linking.createURL('auth');
  const { data, error } = await sb.auth.signInWithOAuth({
    provider: 'google', options: { redirectTo, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
  });
  if (error) throw error;
  const r = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (r.type !== 'success') return; // 自分で閉じた
  const { queryParams } = Linking.parse(r.url);
  if (queryParams?.error === 'access_denied') return;
  if (typeof queryParams?.code !== 'string') throw new Error('google');
  const done = await sb.auth.exchangeCodeForSession(queryParams.code);
  if (done.error) throw done.error;
}
