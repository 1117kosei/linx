import type * as Native from './push';
import { call, LIVE } from './supabase';

/** このスマホでオンにしたか。ログアウトすると消す */
const KEY = 'linx.push';
const subs = new Set<() => void>();
const changed = () => subs.forEach((f) => f());
export const onPush: typeof Native.onPush = (f) => { subs.add(f); return () => { subs.delete(f); }; };
const can = () => LIVE && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const iOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const installed = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

export const readPush: typeof Native.readPush = () => {
  // iPhoneは、ホーム画面に追加したものから開いたときだけ通知を使える
  if (LIVE && iOS() && !installed()) return 'install';
  if (!can()) return 'none';
  if (Notification.permission === 'denied') return 'denied';
  return Notification.permission === 'granted' && localStorage.getItem(KEY) === '1' ? 'on' : 'off';
};

const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const same = (a: ArrayBuffer | null, b: Uint8Array) => !!a && a.byteLength === b.length && new Uint8Array(a).every((x, i) => x === b[i]);

/** このスマホを通知の届け先にする */
async function register() {
  const key = await call<string | null>('push_key');
  if (!key) throw new Error('no_key');
  const applicationServerKey = bytes(key);
  const { pushManager } = await navigator.serviceWorker.ready;
  let sub = await pushManager.getSubscription();
  if (sub && !same(sub.options.applicationServerKey, applicationServerKey)) { await sub.unsubscribe(); sub = null; }
  sub ??= await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
  const { endpoint, keys } = sub.toJSON();
  await call('web_push_add', { p_endpoint: endpoint, p_p256dh: keys?.p256dh, p_auth: keys?.auth });
}

export const turnOnPush: typeof Native.turnOnPush = async () => {
  const now = readPush();
  if (now === 'install' || now === 'none') return now;
  // ボタンを押した直後でないと聞けないので、ほかのことより先に聞く
  if ((await Notification.requestPermission()) !== 'granted') { changed(); return readPush(); }
  await register();
  localStorage.setItem(KEY, '1');
  changed();
  return 'on';
};

export const turnOffPush: typeof Native.turnOffPush = async () => {
  localStorage.removeItem(KEY);
  changed();
  if (!can()) return;
  const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
  if (!sub) return;
  await call('web_push_drop', { p_endpoint: sub.endpoint }).catch(() => {});
  await sub.unsubscribe();
};
export const forgetPush: typeof Native.forgetPush = turnOffPush;

export const resumePush: typeof Native.resumePush = async () => {
  if ('clearAppBadge' in navigator) await navigator.clearAppBadge().catch(() => {});
  if (readPush() === 'on') await register();
};

export const clearChat: typeof Native.clearChat = async (id) => {
  if (!can()) return;
  const reg = await navigator.serviceWorker.getRegistration();
  (await reg?.getNotifications({ tag: `chat-${id}` }))?.forEach((n) => n.close());
};

// ---------- 通知を押したとき（sw.js） ----------
// 閉じていたとき: ?chat=友達 で開く。ログインを待つ間に消えないように、最初に読んでおく
let opened = new URLSearchParams(location.search).get('chat');
if (opened) history.replaceState(null, '', location.pathname);

export const onPushTap: typeof Native.onPushTap = (f) => {
  if (opened) { f(opened); opened = null; }
  if (!('serviceWorker' in navigator)) return () => {};
  // 開いたまま: sw.js から合図が来る
  const hear = (e: MessageEvent) => { if ((e.data?.kind === 'poke' || e.data?.kind === 'chat') && typeof e.data.id === 'string') f(e.data.id); };
  navigator.serviceWorker.addEventListener('message', hear);
  return () => navigator.serviceWorker.removeEventListener('message', hear);
};
