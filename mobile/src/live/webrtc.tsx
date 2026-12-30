import React from 'react';
import { NativeModules, StyleSheet } from 'react-native';

/**
 * 映像と声の部品（スマホアプリ版）。Web版は webrtc.web.tsx。
 * react-native-webrtc は Expo Go に入っていないので、Expo Go では canVideo が false になり、遠隔リンクは写真だけになる。
 * 使い方はブラウザのものとほぼ同じなので、型もブラウザのものとして渡す
 */
type Lib = typeof import('react-native-webrtc');
let lib: Lib | null | undefined;
const rtc = () => {
  // 部品が入っていないアプリで読みこむと、その場で止まってしまう
  if (lib === undefined) lib = NativeModules.WebRTCModule ? (require('react-native-webrtc') as Lib) : null;
  return lib;
};
export const canVideo = () => !!rtc();
export const newPeer = (c: RTCConfiguration) => new (rtc()!.RTCPeerConnection)(c as never) as unknown as RTCPeerConnection;
export const newStream = (tracks: MediaStreamTrack[] = []) => new (rtc()!.MediaStream)(tracks as never) as unknown as MediaStream;
export const getMedia = (c: MediaStreamConstraints) => rtc()!.mediaDevices.getUserMedia(c as never) as unknown as Promise<MediaStream>;

export function Video({ stream, mirror }: { stream: MediaStream; mirror?: boolean; mute?: boolean }) {
  const { RTCView } = rtc()!;
  return <RTCView streamURL={(stream as unknown as { toURL: () => string }).toURL()} objectFit="cover" mirror={!!mirror} style={StyleSheet.absoluteFill} />;
}
