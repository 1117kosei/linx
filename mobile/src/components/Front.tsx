import React, { useEffect, useId, useRef } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { Portal, PortalHost } from '@rn-primitives/portal';

/** 画面全体に重ねて出す（スマホアプリ版）。Modal を使うと、割れた風船の膜（Film）をその手前に出せないので、アプリのいちばん外側に置く */
export function Front({ onBack, children }: { onBack: () => void; children: React.ReactNode }) {
  const back = useRef(onBack);
  back.current = onBack;
  useEffect(() => { const s = BackHandler.addEventListener('hardwareBackPress', () => { back.current(); return true; }); return () => s.remove(); }, []);
  return <Portal name={useId()} hostName="front"><View style={StyleSheet.absoluteFill} accessibilityViewIsModal>{children}</View></Portal>;
}

/** 何よりも手前に出す飾り。押しても下に届く */
export function Film({ children }: { children: React.ReactNode }) {
  return <Portal name={useId()} hostName="film">{children}</Portal>;
}

/** 上の2つが出る場所。App.tsx のいちばん外側に1つだけ置く */
export const FrontHost = () => <><PortalHost name="front" /><PortalHost name="film" /></>;
