import React, { useState } from 'react';
import { Image, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { C } from '../theme';
import { fx } from '../fx';
import { SAMPLE_WALL } from '../samplePhotos';
import { LATER, usePush } from './PushAsk';
import { Button } from './nativecn/Button';
import { Text as UIText } from './nativecn/Text';
import { RingsMark, Sub } from './ui';

const SEEN = 'linx.pushIntro';

/**
 * 最初に開いたときに1回だけ、通知をすすめる画面。何が届くかを見せてから、スマホの許可の画面を出す
 * （許可は一度断られると、スマホの設定からしか直せないため）
 */
export function PushIntro() {
  const { state, busy, turn } = usePush();
  const insets = useSafeAreaInsets();
  const short = useWindowDimensions().height < 700; // 小さいスマホでは、時計が通知と重なるので出さない
  // 前にチャットの「通知をオンにする」を閉じた人には出さない
  const [seen, setSeen] = useState(() => localStorage.getItem(SEEN) === '1' || localStorage.getItem(LATER) === '1');
  if (seen || state !== 'off') return null;
  const done = () => { localStorage.setItem(SEEN, '1'); setSeen(true); };
  const now = new Date();
  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 50, backgroundColor: C.bg, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16 }]} accessibilityViewIsModal>
      <View style={{ flex: 1, justifyContent: 'center' }} accessible accessibilityLabel="スマホに届いた通知の見本">
        <View style={s.phone}>
          <Image source={SAMPLE_WALL} style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]} resizeMode="cover" />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.18)' }]} />
          <Svg style={s.fade} width="100%" height={90}>
            <Defs><LinearGradient id="pushFade" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#fff" stopOpacity={0} /><Stop offset="1" stopColor="#fff" stopOpacity={1} /></LinearGradient></Defs>
            <Rect width="100%" height={90} fill="url(#pushFade)" />
          </Svg>
          {!short && <Text style={s.clock}>{now.getHours()}:{String(now.getMinutes()).padStart(2, '0')}</Text>}
        </View>
        <View style={s.list}>
          <Note title="ミオ" body="今日ひま？会おうよ" at="今" />
          <Note title="ハルからつつかれてます" body="今日の写真、待ってるよ" at="3分前" />
        </View>
      </View>
      <View style={{ paddingHorizontal: 20, paddingTop: 20 }}>
        <Text style={s.title} accessibilityRole="header">友達から届いたら、{'\n'}すぐわかるように</Text>
        <Sub style={{ fontSize: 15, lineHeight: 24, marginTop: 8, marginBottom: 20 }}>メッセージと、つつかれたときに知らせます。</Sub>
        <Button size="lg" disabled={busy} onPress={async () => { fx.tap(); await turn(true); done(); }}><UIText>通知をオンにする</UIText></Button>
        <Button variant="ghost" disabled={busy} onPress={() => { fx.tap(); done(); }}><UIText className="text-muted-foreground">あとで</UIText></Button>
      </View>
    </View>
  );
}

function Note({ title, body, at }: { title: string; body: string; at: string }) {
  return (
    <View style={s.note}>
      <View style={s.icon}><RingsMark size={24} left="#fff" right={C.blue} /></View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: C.ink, fontSize: 14, lineHeight: 20, fontWeight: '800' }} numberOfLines={1}>{title}</Text>
        <Text style={{ color: C.ink, fontSize: 14, lineHeight: 20 }} numberOfLines={1}>{body}</Text>
      </View>
      <Sub style={{ fontSize: 12, alignSelf: 'flex-start' }}>{at}</Sub>
    </View>
  );
}

const s = StyleSheet.create({
  phone: { flex: 1, maxHeight: 440, width: '74%', alignSelf: 'center', borderTopLeftRadius: 38, borderTopRightRadius: 38, overflow: 'hidden' },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  clock: { color: '#fff', fontSize: 64, lineHeight: 76, fontWeight: '700', letterSpacing: -2, textAlign: 'center', marginTop: 24 },
  list: { position: 'absolute', left: 20, right: 20, top: '50%', marginTop: -66, gap: 9 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 11, paddingHorizontal: 13, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.94)', boxShadow: '0 8px 24px rgba(0,0,0,0.13)' },
  icon: { width: 38, height: 38, borderRadius: 9, backgroundColor: '#0B0B0D', alignItems: 'center', justifyContent: 'center' },
  title: { color: C.ink, fontSize: 28, lineHeight: 39, fontWeight: '800' },
});
