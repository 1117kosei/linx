import React, { useState } from 'react';
import { Linking, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../store';
import { C } from '../theme';
import { fx } from '../fx';
import { Avatar, Sub } from '../components/ui';
import { Button } from '../components/nativecn/Button';
import { Text as UIText } from '../components/nativecn/Text';
import { PageHead } from './MemoriesScreen';
import { addPlace, offToday, readNear, removePlace, setOffToday, turnOff, turnOn, type TurnOn } from '../live/near';

const WHY: Record<Exclude<TurnOn, 'ok'>, string> = {
  'expo-go': 'Expo Goでは使えません。アプリ版を入れてためしてね',
  location: '位置情報の許可が必要です',
  always: '位置情報を「常に許可」にすると使えます',
  notify: '通知の許可が必要です',
  token: '通知の準備ができませんでした。少しあとでもう一度ためしてね',
};
const ROW = 'flex-row items-center gap-3 rounded-[22px] border border-border bg-card p-3';

function Toggle({ on, label, busy, onChange }: { on: boolean; label: string; busy?: boolean; onChange: (v: boolean) => void }) {
  return <Switch value={on} disabled={busy} onValueChange={(v) => { fx.tap(); onChange(v); }} trackColor={{ true: C.ink, false: C.line }} thumbColor="#fff" ios_backgroundColor={C.line} accessibilityLabel={label} />;
}

/** 近くにいる友達のお知らせの設定（プロフィールの設定から。アプリ版だけ） */
export function NearScreen() {
  const st = useStore();
  const insets = useSafeAreaInsets();
  const [p, setP] = useState(readNear);
  const [busy, setBusy] = useState(false);
  const [denied, setDenied] = useState(false);
  const picks = st.live?.near.picks ?? [];

  const main = async (v: boolean) => {
    setBusy(true);
    try {
      if (v) {
        const r = await turnOn();
        setDenied(r === 'location' || r === 'always' || r === 'notify');
        if (r !== 'ok') st.show(WHY[r]);
      } else {
        await turnOff();
      }
    } catch {
      st.show('うまくいきませんでした。もう一度ためしてね');
    }
    setP(readNear());
    setBusy(false);
  };
  const add = async (name: string) => {
    fx.tap();
    setBusy(true);
    try {
      const next = await addPlace(name);
      if (next) { setP(next); st.show(`いまいる場所を「${name}」にしました`); } else st.show(WHY.location);
    } catch {
      st.show('いまいる場所がわかりませんでした');
    }
    setBusy(false);
  };
  const head = (t: string, sub: string) => (
    <View style={{ gap: 2, marginTop: 14 }}>
      <Text style={{ color: C.ink, fontWeight: '800', fontSize: 16 }}>{t}</Text>
      <Sub style={{ fontSize: 12, lineHeight: 18 }}>{sub}</Sub>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
      <PageHead title="近くにいる友達" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 160, gap: 8 }}>
        <View className={ROW}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: C.ink, fontWeight: '800' }}>近くにいたら知らせる</Text>
            <Sub style={{ fontSize: 12, lineHeight: 18 }}>おたがいにオンの友達が近くにいると、2人に通知が届きます</Sub>
          </View>
          <Toggle on={p.on} busy={busy} label="近くにいたら知らせる" onChange={main} />
        </View>
        {denied && <Button variant="outline" onPress={() => Linking.openSettings()}><UIText>スマホの設定を開く</UIText></Button>}
        {p.on && (
          <View className={ROW}>
            <Text style={{ flex: 1, color: C.ink, fontWeight: '800' }}>今日はオフ</Text>
            <Toggle on={offToday(p)} label="今日はオフ" onChange={(v) => setP(setOffToday(v))} />
          </View>
        )}
        <Sub style={{ fontSize: 12, lineHeight: 18 }}>場所や距離は、友達には見えません。位置は近いかどうかを比べるためだけに使い、最後の1か所だけを、長くても1時間ほどで消します。</Sub>

        {head('知らせる友達', '相手もあなたをオンにしているときだけ届きます。オンにしたことは、相手にはわかりません')}
        {!st.friends.length && <Sub>まだ友達がいません</Sub>}
        {st.friends.map((f) => (
          <View key={f.id} className={ROW}>
            <Avatar f={f} size={40} />
            <Text style={{ flex: 1, color: C.ink, fontWeight: '800' }} numberOfLines={1}>{f.name}</Text>
            <Toggle on={picks.includes(f.id)} label={`${f.name}を知らせる`} onChange={(v) => st.live?.near.pick(f.id, v)} />
          </View>
        ))}

        {head('鳴らさない場所', 'まわり300mくらいにいる間は、位置を送りません。この場所はスマホの中だけに保存します')}
        {p.places.map((x) => (
          <View key={x.id} className={ROW}>
            <Text style={{ flex: 1, color: C.ink, fontWeight: '800' }}>{x.name}</Text>
            <Pressable onPress={() => { fx.tap(); setP(removePlace(x.id)); }} hitSlop={10} accessibilityRole="button" accessibilityLabel={`${x.name}を消す`}><Text style={{ color: C.muted, fontWeight: '700' }}>消す</Text></Pressable>
          </View>
        ))}
        <Sub style={{ fontSize: 12 }}>いまいる場所を追加</Sub>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {['家', '学校', 'そのほか'].map((n) => (
            <Button key={n} variant="outline" className="flex-1 h-11 rounded-xl px-1" disabled={busy} onPress={() => add(n)}><UIText className="text-sm">＋ {n}</UIText></Button>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}
