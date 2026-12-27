/**
 * スマホの通知（つつかれたとき）。今はWeb版だけ（push.web.ts）。
 * アプリ版の通知は near.ts と同じ Expo の仕組みになるので、アプリとして配るときに足す
 */
export type PushState =
  /** オンにできる */ | 'off'
  | 'on'
  /** iPhone: ホーム画面に追加してから開くと使える */ | 'install'
  /** スマホの設定で通知が止められている */ | 'denied'
  /** この機種・ブラウザでは使えない */ | 'none';

export const readPush = (): PushState => 'none';
export const turnOnPush = async (): Promise<PushState> => 'none';
export const turnOffPush = async (): Promise<void> => {};
/** Linxを開いたとき: 届け先が変わっていないか確かめて、アイコンの数字を消す */
export const resumePush = async (): Promise<void> => {};
/** ログアウトする前に: このスマホには送らないようにする */
export const forgetPush = async (): Promise<void> => {};
/** オン・オフが変わったら f を呼ぶ */
export const onPush = (_f: () => void): (() => void) => () => {};
/** 通知を押したら f を呼ぶ */
export const onPushTap = (_f: (friendId: string) => void): (() => void) => () => {};
