import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { onPush, readPush, turnOffPush, turnOnPush, type PushState } from '../live/push';
import { useStore } from '../store';
import { C } from '../theme';
import { fx } from '../fx';
import { Sub } from './ui';
import { Toggle } from './Toggle';

const HOW = 'Safariの共有ボタンから「ホーム画面に追加」して、そのLinxを開くとオンにできます（もう一度ログインします）';
const WHY: Partial<Record<PushState, string>> = {
  install: HOW,
  denied: 'スマホの設定で、Linxの通知を許可してね',
  none: Platform.OS === 'web' ? 'このブラウザでは通知を使えません' : 'Expo Goでは通知を使えません。アプリとして入れると使えます',
  off: '通知はオンになっていません',
};

/** 通知のオン・オフ。画面のあちこちで同じ状態を使う */
export function usePush() {
  const st = useStore();
  const [state, setState] = useState(readPush);
  const [busy, setBusy] = useState(false);
  React.useEffect(() => onPush(() => setState(readPush())), []);
  const turn = async (on: boolean) => {
    setBusy(true);
    try {
      const r = on ? await turnOnPush() : (await turnOffPush(), readPush());
      if (on) st.show(r === 'on' ? 'メッセージが届いたとき・つつかれたときに通知します' : WHY[r] ?? '');
    } catch {
      st.show('うまくいきませんでした。もう一度ためしてね');
    }
    setBusy(false);
  };
  return { state, busy, turn };
}

export const LATER = 'linx.pushLater';
/** チャット一覧の上に出す「通知をオンにする」のさそい。オンにするか閉じると、もう出さない */
export function PushAsk() {
  const { state, busy, turn } = usePush();
  const [later, setLater] = useState(() => localStorage.getItem(LATER) === '1');
  if (later || (state !== 'off' && state !== 'install')) return null;
  return (
    <View style={s.ask}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={s.title}>メッセージが届いたら、スマホに通知</Text>
        <Sub style={s.sub}>{state === 'install' ? HOW : '友達からのメッセージと、つつかれたときに届きます'}</Sub>
      </View>
      {state === 'off' && (
        <Pressable onPress={() => { fx.tap(); turn(true); }} disabled={busy} style={({ pressed }) => [s.on, (busy || pressed) && { opacity: 0.6 }]} accessibilityRole="button">
          <Text style={{ color: '#fff', fontSize: 13, fontWeight: '800' }}>オンにする</Text>
        </Pressable>
      )}
      <Pressable onPress={() => { fx.tap(); localStorage.setItem(LATER, '1'); setLater(true); }} hitSlop={12} accessibilityRole="button" accessibilityLabel="閉じる">
        <Text style={{ color: C.muted, fontSize: 18 }}>×</Text>
      </Pressable>
    </View>
  );
}

function Row({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={s.title}>{title}</Text>
        <Sub style={s.sub}>{sub}</Sub>
      </View>
      {children}
    </View>
  );
}

/** 設定の中の、通知とつつくのところ */
export function PushSettings() {
  const st = useStore();
  const { state, busy, turn } = usePush();
  return (
    <View style={{ gap: 14, paddingVertical: 6 }}>
      <Row title="スマホに通知" sub={state === 'on' || state === 'off' ? '友達からのメッセージと、つつかれたときに届きます' : WHY[state]!}>
        {(state === 'on' || state === 'off') && <Toggle on={state === 'on'} busy={busy} label="スマホに通知" onChange={turn} />}
      </Row>
      {state === 'on' && (
        <Row title="メッセージの通知" sub="オフにすると、つつかれたときだけ届きます">
          <Toggle on={st.chatPush} label="メッセージの通知" onChange={st.setChatPush} />
        </Row>
      )}
      <Row title="今日はつつかれ休み" sub="友達には「お休み中」と出ます。明日になると終わります">
        <Toggle on={st.pokeRest} label="今日はつつかれ休み" onChange={st.setPokeRest} />
      </Row>
    </View>
  );
}

const s = StyleSheet.create({
  ask: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 12, marginBottom: 12, padding: 14, borderRadius: 18, backgroundColor: C.surface },
  title: { color: C.ink, fontSize: 15, fontWeight: '800' },
  sub: { fontSize: 12, lineHeight: 18 },
  on: { height: 34, borderRadius: 17, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: C.ink },
});
