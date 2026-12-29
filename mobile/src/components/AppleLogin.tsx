import React, { useEffect, useState } from 'react';
import * as Apple from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import { SERVER_KEY, SERVER_URL } from '../config';
import { sb } from '../live/supabase';

/** サーバー（Supabase の Authentication → Providers → Apple）でオンになっていて、使えるiPhoneのときだけボタンを出す */
async function appleOn() {
  try {
    if (!(await Apple.isAvailableAsync())) return false;
    const r = await fetch(`${SERVER_URL}/auth/v1/settings`, { headers: { apikey: SERVER_KEY } });
    return !!(await r.json()).external?.apple;
  } catch {
    return false;
  }
}

async function signIn() {
  const nonce = Crypto.randomUUID();
  const got = await Apple.signInAsync({
    requestedScopes: [Apple.AppleAuthenticationScope.FULL_NAME, Apple.AppleAuthenticationScope.EMAIL],
    nonce: await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce),
  });
  if (!got.identityToken) throw new Error('apple');
  const { error } = await sb.auth.signInWithIdToken({ provider: 'apple', token: got.identityToken, nonce });
  if (error) throw error;
  // 名前が届くのは、いちばん最初の1回だけ
  const name = [got.fullName?.familyName, got.fullName?.givenName].filter(Boolean).join(' ');
  if (name) await sb.auth.updateUser({ data: { name } });
}

export function AppleLogin({ onError }: { onError: (s: string) => void }) {
  const [on, setOn] = useState(false);
  useEffect(() => { appleOn().then(setOn); }, []);
  if (!on) return null;
  return (
    <Apple.AppleAuthenticationButton buttonType={Apple.AppleAuthenticationButtonType.CONTINUE} buttonStyle={Apple.AppleAuthenticationButtonStyle.BLACK} cornerRadius={14} style={{ height: 48 }}
      onPress={() => { signIn().catch((e) => { if ((e as { code?: string }).code !== 'ERR_REQUEST_CANCELED') onError('Appleでサインインできませんでした。もう一度ためすか、メールアドレスで登録してください'); }); }} />
  );
}
