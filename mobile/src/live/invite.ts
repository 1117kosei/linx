import { Platform } from 'react-native';
import { WEB_URL } from '../config';

/** 友達の招待（add）か、いま撮ろうとしている集まりの番号（link） */
export type Invite = { kind: 'add' | 'link'; value: string };

const base = () => (Platform.OS === 'web' ? location.origin + location.pathname : WEB_URL);
/** openExternalBrowser=1: LINEで開いたときに、LINEの中ではなくSafariやChromeで開く（LINEの中ではGoogleログインやカメラが使えないことがある） */
export const inviteUrl = (i: Invite) => `${base()}?${i.kind}=${i.value}&openExternalBrowser=1`;

/** Linxを開くだけのURL */
export const homeUrl = () => `${base()}?openExternalBrowser=1`;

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
/** 今の画面をいつものブラウザで開き直すためのURL。覚えている招待も持っていく */
export function outsideUrl() {
  const s = localStorage.getItem(KEY);
  return s ? inviteUrl(JSON.parse(s) as Invite) : homeUrl();
}
export const invited = () => !!localStorage.getItem(KEY);
