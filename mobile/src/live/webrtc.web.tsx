import React, { createElement, useEffect, useRef } from 'react';

/** 映像と声の部品（Web版）。ブラウザの機能をそのまま使う。スマホアプリ版は webrtc.tsx */
export const canVideo = () => typeof RTCPeerConnection !== 'undefined' && typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
export const newPeer = (c: RTCConfiguration) => new RTCPeerConnection(c);
export const newStream = (tracks: MediaStreamTrack[] = []) => new MediaStream(tracks);
export const getMedia = (c: MediaStreamConstraints) => navigator.mediaDevices.getUserMedia(c);

/** 相手の映像と声、または自分の映像（mute。自分の声は出さない） */
export function Video({ stream, mirror, mute }: { stream: MediaStream; mirror?: boolean; mute?: boolean }) {
  const v = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = v.current;
    if (!el) return;
    el.srcObject = stream;
    el.muted = !!mute;
    const play = () => { el.play().catch(() => {}); };
    play();
    // 音つきの映像は、画面にさわるまで始められないブラウザがある
    document.addEventListener('pointerdown', play);
    return () => { document.removeEventListener('pointerdown', play); el.srcObject = null; };
  }, [stream, mute]);
  return createElement('video', { ref: v, autoPlay: true, playsInline: true, style: { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', transform: mirror ? 'scaleX(-1)' : undefined } });
}
