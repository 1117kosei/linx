import { Platform } from 'react-native';
import { WEB_URL } from '../config';

/** 友達の招待（add）か、いま撮ろうとしている集まりの番号（link） */
export type Invite = { kind: 'add' | 'link'; value: string };

const base = () => (Platform.OS === 'web' ? location.origin + location.pathname : WEB_URL);
export const inviteUrl = (i: Invite) => `${base()}?${i.kind}=${i.value}`;

/** 読み取ったQRコードや貼りつけた文字から招待を取り出す（文章の中のURLでもよい） */
export function parseInvite(text: string): Invite | null {
  const add = text.match(/[?&]add=([0-9a-f]{32})\b/);
  if (add) return { kind: 'add', value: add[1] };
  const link = text.match(/[?&]link=(\d{6})\b/);
  return link ? { kind: 'link', value: link[1] } : null;
}

const KEY = 'linx.invite';
/** 招待URLから開いたとき: ログインや登録が終わるまで覚えておく */
if (Platform.OS === 'web') {
  const i = parseInvite(location.search);
  if (i) {
    localStorage.setItem(KEY, JSON.stringify({ ...i, at: Date.now() }));
    history.replaceState(null, '', location.pathname);
  }
}
export function takeInvite(): Invite | null {
  const s = localStorage.getItem(KEY);
  localStorage.removeItem(KEY);
  if (!s) return null;
  const { at, ...i } = JSON.parse(s) as Invite & { at: number };
  // 集まりの番号はその場かぎり
  return i.kind === 'link' && Date.now() - at > 30 * 60e3 ? null : i;
}
export const invited = () => !!localStorage.getItem(KEY);
