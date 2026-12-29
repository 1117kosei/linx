import React from 'react';
import { Modal } from 'react-native';

/** 画面全体に重ねて出す（Web版）。スマホアプリ版は Front.tsx */
export function Front({ onBack, children }: { /** Androidの戻るボタンなど */ onBack: () => void; children: React.ReactNode }) {
  return <Modal visible transparent animationType="none" onRequestClose={onBack} statusBarTranslucent>{children}</Modal>;
}
export const FrontHost = () => null;
