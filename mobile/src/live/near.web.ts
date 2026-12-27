import type * as Native from './near';

// Web版では、閉じている間の位置を調べられないので、近くにいる友達のお知らせはアプリ版だけ（near.ts）
export const NEAR = false;
const none: Native.NearPrefs = { on: false, off: '', places: [] };
export const readNear: typeof Native.readNear = () => none;
export const offToday: typeof Native.offToday = () => false;
export const turnOn: typeof Native.turnOn = async () => 'expo-go';
export const turnOff: typeof Native.turnOff = async () => none;
export const setOffToday: typeof Native.setOffToday = () => none;
export const addPlace: typeof Native.addPlace = async () => null;
export const removePlace: typeof Native.removePlace = () => none;
export const onNearTap: typeof Native.onNearTap = () => () => {};
export const resumeNear: typeof Native.resumeNear = async () => {};
export const forgetNear: typeof Native.forgetNear = async () => {};
