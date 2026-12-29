import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { noti, onTap } from './noti';
import { call } from './supabase';

/**
 * スマホの通知（つつかれたとき・チャットのメッセージが届いたとき）。スマホアプリ版（Expo の通知）。Web版は push.web.ts。
 * Expo Go では動かない。自分のアプリとして作り、`eas init` をすると使える
 */
export type PushState =
  /** オンにできる */ | 'off'
  | 'on'
  /** iPhoneのWeb版: ホーム画面に追加してから開くと使える */ | 'install'
  /** スマホの設定で通知が止められている */ | 'denied'
  /** この機種・ブラウザでは使えない */ | 'none';

/** オンにしたときの届け先。ログアウトすると消す */
const KEY = 'linx.push';
const subs = new Set<() => void>();
const changed = () => subs.forEach((f) => f());
/** オン・オフが変わったら f を呼ぶ */
export const onPush = (f: () => void): (() => void) => { subs.add(f); return () => { subs.delete(f); }; };

const can = () => !!noti() && !!(Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId);
let denied = false; // 許可はあとからしか調べられないので、覚えておく
export const readPush = (): PushState => (!can() ? 'none' : denied ? 'denied' : localStorage.getItem(KEY) ? 'on' : 'off');

async function channels(N: NonNullable<ReturnType<typeof noti>>) {
  if (Platform.OS !== 'android') return;
  await N.setNotificationChannelAsync('poke', { name: 'つつく', importance: N.AndroidImportance.HIGH });
  await N.setNotificationChannelAsync('chat', { name: 'メッセージ', importance: N.AndroidImportance.HIGH });
}
/** このスマホを通知の届け先にする */
async function register() {
  await channels(noti()!);
  const { data } = await noti()!.getExpoPushTokenAsync();
  await call('poke_token', { p_token: data, p_on: true });
  localStorage.setItem(KEY, data);
}

export const turnOnPush = async (): Promise<PushState> => {
  const N = noti();
  if (!N || !can()) return 'none';
  // Android 13からは、通知の種類（チャンネル）を先に作らないと、許可を聞く画面が出ない
  await channels(N);
  denied = !(await N.requestPermissionsAsync()).granted;
  if (!denied) await register();
  changed();
  return readPush();
};
export const turnOffPush = async (): Promise<void> => {
  const token = localStorage.getItem(KEY);
  localStorage.removeItem(KEY);
  changed();
  if (token) await call('poke_token', { p_token: token, p_on: false });
};
/** Linxを開いたとき: 許可が残っているか・届け先が変わっていないか確かめて、アイコンの数字を消す */
export const resumePush = async (): Promise<void> => {
  const N = noti();
  if (!N || !can()) return;
  await N.setBadgeCountAsync(0).catch(() => {});
  const p = await N.getPermissionsAsync();
  const was = denied;
  denied = !p.granted && !p.canAskAgain;
  if (was !== denied) changed();
  if (p.granted && localStorage.getItem(KEY)) await register();
};
/** ログアウトする前に: このスマホには送らないようにする */
export const forgetPush = turnOffPush;
/** 通知を押したら f を呼ぶ */
export const onPushTap = (f: (friendId: string) => void): (() => void) => onTap(['poke', 'chat'], f);
/** チャットを開いたら、そのチャットの通知をスマホから片づける */
export const clearChat = async (id: string): Promise<void> => {
  const N = noti();
  if (!N) return;
  for (const n of await N.getPresentedNotificationsAsync()) {
    const d = n.request.content.data;
    if (d?.kind === 'chat' && d.id === id) await N.dismissNotificationAsync(n.request.identifier);
  }
};
