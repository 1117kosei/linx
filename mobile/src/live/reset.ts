import { createClient, type AuthError, type SupabaseClient } from '@supabase/supabase-js';
import { SERVER_KEY, SERVER_URL } from '../config';
import { sb } from './supabase';

/**
 * パスワードの再設定。メールのリンクではなく番号を使う（リンクだと、アプリやLINEの中から始めた人が別のブラウザに飛ばされてしまう）。
 * メールの文と送り方は Supabase の設定にある（mobile/README.md）
 */
export const sendCode = async (email: string): Promise<AuthError | null> => (await sb.auth.resetPasswordForEmail(email)).error;

/**
 * 番号を確かめて、新しいパスワードにして、そのままログインする。
 * 途中でログインした画面に切りかわらないように、終わるまでは別の入れ物で進める。
 * 番号は1回しか使えないので、パスワードだけ直してもう一度押したときは、確かめたところから続ける
 */
export function resetter() {
  let done: { email: string; c: SupabaseClient } | null = null;
  return async (email: string, code: string, password: string): Promise<AuthError | null> => {
    if (done?.email !== email) {
      const c = createClient(SERVER_URL, SERVER_KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'linx.reset' } });
      const { error } = await c.auth.verifyOtp({ email, token: code, type: 'recovery' });
      if (error) return error;
      done = { email, c };
    }
    const { auth } = done.c;
    const { error } = await auth.updateUser({ password });
    // 前と同じパスワードだったときは、思い出せたということなので、そのまま入る
    if (error && error.code !== 'same_password') return error;
    // 前のパスワードで入っていたほかのスマホは、ログアウトさせる
    await auth.signOut({ scope: 'others' });
    const { data } = await auth.getSession();
    return (await sb.auth.setSession(data.session!)).error;
  };
}
