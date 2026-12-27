import { Platform } from 'react-native';
import { isRunningInExpoGo } from 'expo';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { call, LIVE } from './supabase';

/**
 * 近くにいる友達のお知らせ（アプリ版だけ。Web版は near.web.ts）。
 * スマホが動いたときに、だいたいの位置をサーバーに送るだけ。近いかどうかはサーバーが比べて、通知で知らせる。
 * オン・オフと「鳴らさない場所」はこのスマホの中だけに持ち、サーバーには送らない。
 */
export const NEAR = LIVE;

export type Place = { id: string; name: string; lat: number; lng: number };
export type NearPrefs = { on: boolean; /** 「今日はオフ」にした日 */ off: string; places: Place[] };
type Spot = { lat: number; lng: number };

const TASK = 'linx-near';
const KEY = 'linx.near';
/** 鳴らさない場所の広さ（m） */
const QUIET = 300;
/** これより短い間隔では送らない */
const GAP = 2 * 60e3;

const day = () => new Date().toDateString();
export const offToday = (p: NearPrefs) => p.off === day();
export function readNear(): NearPrefs {
  try { return { on: false, off: '', places: [], ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return { on: false, off: '', places: [] }; }
}
const write = (p: NearPrefs) => { localStorage.setItem(KEY, JSON.stringify(p)); return p; };

function meters(a: Spot, b: Spot) {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12742000 * Math.asin(Math.min(1, Math.sqrt(h)));
}
/** 丸めてから送る。くわしい位置はスマホの外に出さない（約100m） */
const rough = (n: number) => Math.round(n * 1000) / 1000;

// ---------- 位置を送る ----------
// 送る・消すは1つずつ順番に。オフにしたあとで、前の位置が遅れて届かないようにする
let line: Promise<void> = Promise.resolve();
const queue = (f: () => Promise<void>) => { line = line.then(f).catch(() => { /* 電波がないときなど。次に動いたときに送り直す */ }); return line; };
let last = 0;
let later: ReturnType<typeof setTimeout> | null = null;
let cleared = false;

function clearSpot() {
  if (later) { clearTimeout(later); later = null; }
  return queue(async () => { if (!cleared) { await call('near_clear'); cleared = true; } });
}

function report(at: Spot): Promise<void> {
  if (later) { clearTimeout(later); later = null; }
  const p = readNear();
  if (!p.on) return Promise.resolve();
  if (offToday(p) || p.places.some((x) => meters(x, at) <= QUIET)) return clearSpot();
  const wait = last + GAP - Date.now();
  // 移動中に送りすぎない。着いた場所は、少しあとで必ず送る
  if (wait > 0) { later = setTimeout(() => { report(at); }, wait); return Promise.resolve(); }
  return queue(async () => {
    const now = readNear();
    if (!now.on || offToday(now)) return;
    cleared = false;
    await call('near_report', { p_lat: rough(at.lat), p_lng: rough(at.lng) });
    last = Date.now();
  });
}

const spotOf = (l: Location.LocationObject): Spot | null =>
  ((l.coords.accuracy ?? 0) > 300 ? null : { lat: l.coords.latitude, lng: l.coords.longitude });

// アプリが閉じている間にも呼ばれるので、いちばん外側で決めておく
if (NEAR) {
  TaskManager.defineTask<{ locations?: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
    const l = data?.locations?.at(-1);
    const at = !error && l ? spotOf(l) : null;
    if (at) await report(at);
  });
}

async function track() {
  if (await Location.hasStartedLocationUpdatesAsync(TASK)) return;
  await Location.startLocationUpdatesAsync(TASK, {
    accuracy: Location.Accuracy.Balanced,
    distanceInterval: Platform.OS === 'ios' ? 150 : 0, // Androidは止まっていても時間ごとに届く
    timeInterval: 10 * 60e3,
    activityType: Location.ActivityType.Other,
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: false,
  });
}
async function untrack() {
  try { if (await Location.hasStartedLocationUpdatesAsync(TASK)) await Location.stopLocationUpdatesAsync(TASK); } catch { /* 動いていなかった */ }
}
async function reportNow() {
  const l = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  last = 0;
  const at = spotOf(l);
  if (at) await report(at);
}

// ---------- 通知 ----------
// Expo Go では通知の部品が動かないことがあるので、使うときにだけ読みこむ
type Noti = typeof import('expo-notifications');
const noti = (): Noti | null => (NEAR && !isRunningInExpoGo() ? (require('expo-notifications') as Noti) : null);
noti()?.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

const TOKEN = 'linx.pushToken';
/** このスマホを通知の届け先にする。できたら true */
async function register(): Promise<boolean> {
  const N = noti();
  if (!N) return false;
  try {
    const { data } = await N.getExpoPushTokenAsync();
    await call('push_token_add', { p_token: data });
    localStorage.setItem(TOKEN, data);
    return true;
  } catch (e) {
    console.warn('通知の届け先を登録できませんでした', e);
    return false;
  }
}

/** 通知を押したら f を呼ぶ（閉じていたアプリが通知から開いたときも） */
export function onNearTap(f: (friendId: string) => void): () => void {
  const N = noti();
  if (!N) return () => {};
  const go = (r: { notification: { request: { content: { data?: Record<string, unknown> } } } } | null) => {
    const d = r?.notification.request.content.data;
    if (d?.kind !== 'near' || typeof d.id !== 'string') return;
    N.clearLastNotificationResponse();
    f(d.id);
  };
  go(N.getLastNotificationResponse());
  const sub = N.addNotificationResponseReceivedListener(go);
  return () => sub.remove();
}

// ---------- 設定 ----------
export type TurnOn = 'ok' | 'expo-go' | 'location' | 'always' | 'notify' | 'token';

/** オンにする。許可をもらえなかったら、どれが足りないかを返す */
export async function turnOn(): Promise<TurnOn> {
  const N = noti();
  if (!N) return 'expo-go';
  if (!(await Location.requestForegroundPermissionsAsync()).granted) return 'location';
  if (!(await Location.requestBackgroundPermissionsAsync()).granted) return 'always';
  if (Platform.OS === 'android') await N.setNotificationChannelAsync('near', { name: '近くにいる友達', importance: N.AndroidImportance.HIGH });
  if (!(await N.requestPermissionsAsync()).granted) return 'notify';
  if (!(await register())) return 'token';
  await track();
  write({ ...readNear(), on: true, off: '' });
  reportNow().catch(() => { /* 次に動いたときに送る */ });
  return 'ok';
}

export async function turnOff(): Promise<NearPrefs> {
  const p = write({ ...readNear(), on: false, off: '' });
  await untrack();
  cleared = false;
  clearSpot();
  return p;
}

export function setOffToday(off: boolean): NearPrefs {
  const p = write({ ...readNear(), off: off ? day() : '' });
  if (off) { cleared = false; clearSpot(); } else reportNow().catch(() => {});
  return p;
}

/** いまいる場所を「鳴らさない場所」にする */
export async function addPlace(name: string): Promise<NearPrefs | null> {
  if (!(await Location.requestForegroundPermissionsAsync()).granted) return null;
  const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  const before = readNear();
  const p = write({ ...before, places: [...before.places, { id: String(Date.now()), name, lat: coords.latitude, lng: coords.longitude }] });
  if (p.on) { cleared = false; clearSpot(); }
  return p;
}
export function removePlace(id: string): NearPrefs {
  const before = readNear();
  return write({ ...before, places: before.places.filter((x) => x.id !== id) });
}

/** アプリを開いたとき: オンなら、止まっていないか・許可が残っているかを確かめる */
export async function resumeNear(): Promise<void> {
  if (!NEAR || !readNear().on || isRunningInExpoGo()) return;
  // 設定アプリで許可を外されていたら、オフに戻す
  if (!(await Location.getBackgroundPermissionsAsync()).granted) { await turnOff(); return; }
  await register();
  await track();
  await reportNow();
}

/** ログアウトする前に: 送るのをやめて、このスマホに残っている設定も消す */
export async function forgetNear(): Promise<void> {
  if (!NEAR) return;
  const token = localStorage.getItem(TOKEN);
  if (readNear().on) await turnOff();
  localStorage.removeItem(KEY);
  localStorage.removeItem(TOKEN);
  await line;
  if (token) await call('push_token_drop', { p_token: token }).catch(() => {});
}
