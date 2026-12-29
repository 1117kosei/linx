import React from 'react';
import { Linking, Platform, Pressable, Text, View } from 'react-native';
import { WEB_URL } from '../config';
import { fx } from '../fx';
import { C } from '../theme';
import { Sub } from './ui';

/** 利用のルール（/terms.html）とプライバシーポリシー（/privacy.html）。中身はリポジトリのいちばん上にある */
export function openRules(page: 'terms' | 'privacy') {
  const url = `${WEB_URL}${page}.html`;
  if (Platform.OS === 'web') window.open(url, '_blank', 'noopener'); else Linking.openURL(url).catch(() => {});
}

/** 小さな文字のボタン */
export const Link = ({ onPress, children }: { onPress: () => void; children: string }) => (
  <Pressable onPress={() => { fx.tap(); onPress(); }} hitSlop={6} style={{ paddingVertical: 8 }} accessibilityRole="button"><Text style={{ color: C.muted, fontSize: 13 }}>{children}</Text></Pressable>
);

/** アカウントを作る前に出す、ルールへの同意 */
export const Agree = () => (
  <View style={{ alignItems: 'center' }}>
    <Sub style={{ textAlign: 'center' }}>始めると、次の2つに同意したことになります</Sub>
    <View style={{ flexDirection: 'row', gap: 18 }}><Link onPress={() => openRules('terms')}>利用のルール</Link><Link onPress={() => openRules('privacy')}>プライバシーポリシー</Link></View>
  </View>
);
