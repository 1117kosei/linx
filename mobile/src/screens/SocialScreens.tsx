import React, { useMemo, useState } from 'react';
import { LinkAvatar } from '../components/LinkAvatar';
import { Pressable, ScrollView, Share, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../store';
import { useNav } from '../nav';
import { C } from '../theme';
import { fx } from '../fx';
import { agoText, daysUntil, Friend, ME } from '../data';
import { Avatar, Sub } from '../components/ui';
import { PageHead } from './MemoriesScreen';
import { Button } from '../components/nativecn/Button';
import { Card } from '../components/nativecn/Card';
import { Input } from '../components/nativecn/Input';
import { Text as UIText } from '../components/nativecn/Text';

/** まだ友達じゃない人（ダミー）。mutual は共通の友達 */
const OTHERS: (Friend & { mutual: string[] })[] = [
  { id: 'nana_n', name: 'なな', handle: 'nana_n', color: '#ff8fab', month: 5, day: 3, close: false, mutual: ['yui_yui', 'mio.mio', 'ren_r'] },
  { id: 'hiro.h', name: 'ひろ', handle: 'hiro.h', color: '#4cc9f0', month: 8, day: 21, close: false, mutual: ['haruto.k', 'sota88'] },
  { id: 'akari_a', name: 'あかり', handle: 'akari_a', color: '#f9c74f', month: 11, day: 9, close: false, mutual: ['sakura_0412'] },
  { id: 'kento_k', name: 'けんと', handle: 'kento_k', color: '#90be6d', month: 2, day: 17, close: false, mutual: ['kaito_k', 'riku_r'] },
];

/** 友達を追加: いちばん上は「会ってリンク」。IDで探す・招待リンク・知り合いかも */
export function AddFriendScreen() {
  const st = useStore();
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');
  const isFriend = (id: string) => st.friends.some((f) => f.id === id);
  const add = (f: Friend) => {
    fx.pop();
    st.addFriend(f);
    st.show(`${f.name}さんと友達になりました。会ってリンクすると仲が深まります`);
  };
  const key = q.trim().replace(/^@/, '').toLowerCase();
  const hit = key ? [...OTHERS, ...st.friends].find((f) => f.handle.toLowerCase() === key) : undefined;
  const invite = async () => {
    fx.tap();
    try {
      await Share.share({ message: `Linxで友達になろう！ @${st.me.handle} https://linx.app/u/${st.me.handle}` });
    } catch {
      st.show('ここでは送れません。スマホのアプリで試してね');
    }
  };
  const mutualText = (ids: string[]) => {
    const ns = ids.map((id) => st.friend(id)?.name).filter(Boolean) as string[];
    return ns.length > 1 ? `${ns[0]}さんほか${ns.length - 1}人と共通の友達` : `${ns[0]}さんと共通の友達`;
  };
  const row = (f: Friend, sub: string) => (
    <View key={f.id} className="flex-row items-center gap-3 rounded-[22px] border border-border bg-card p-3">
      <Avatar f={f} size={44} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: C.ink, fontWeight: '800' }}>{f.name}</Text>
        <Sub>@{f.handle} ・ {sub}</Sub>
      </View>
      {isFriend(f.id)
        ? <Sub>友達</Sub>
        : <Button size="sm" onPress={() => add(f)}><UIText>追加</UIText></Button>}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
      <PageHead title="友達を追加" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 140, gap: 14 }} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => nav.openLink()} className="gap-1 rounded-[22px] border border-primary bg-primary/10 p-4 active:opacity-80">
          <Text style={{ color: C.ink, fontSize: 17, fontWeight: '800' }}>会ったら、リンクして友達になる</Text>
          <Sub>スマホを重ねて振るだけ。その場で友達になれて、一緒に写真も撮れます</Sub>
        </Pressable>

        <Card className="gap-3 p-4">
          <Text style={{ color: C.ink, fontWeight: '800' }}>IDでさがす</Text>
          <Input value={q} onChangeText={setQ} placeholder="@ID を入力（例: nana_n）" autoCapitalize="none" autoCorrect={false} />
          {key ? (hit ? row(hit, isFriend(hit.id) ? 'もう友達です' : 'みつかりました') : <Sub>@{key} は見つかりませんでした</Sub>) : null}
        </Card>

        <Card className="flex-row items-center gap-3 p-4">
          <View style={{ flex: 1, gap: 2 }}>
            <Sub>あなたのID</Sub>
            <Text style={{ color: C.ink, fontWeight: '900', fontSize: 18 }}>@{st.me.handle}</Text>
          </View>
          <Button variant="outline" onPress={invite}><UIText>招待リンクを送る</UIText></Button>
        </Card>

        <Text style={{ color: C.ink, fontWeight: '800', fontSize: 16, marginTop: 4 }}>知り合いかも</Text>
        {OTHERS.map((f) => row(f, mutualText(f.mutual)))}
      </ScrollView>
    </View>
  );
}

type Notif = { key: string; who: Friend; text: string; when: string; at?: number; go?: () => void };
const ago = (at?: number) => agoText(at ? Math.floor((Date.now() - at) / 6e4) : 0);

/** お知らせ: 自分の投稿への反応・コメント、誕生日、リンク記念日、つつかれた、友達追加 */
export function NotifsScreen() {
  const st = useStore();
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const list = useMemo(() => {
    const out: Notif[] = [];
    const mem = (id: string) => () => nav.open({ kind: 'memories', id });
    st.posts.filter((p) => p.from === 'me' || p.with.includes('me')).forEach((p) => {
      p.reactions.filter((r) => r.who !== 'me').forEach((r, i) => {
        const f = st.friend(r.who);
        if (f) out.push({ key: `r${p.id}${i}`, who: f, text: `があなたの「${p.title || (p.album ? '友達との写真' : 'きょうの投稿')}」に${f.month || r.month ? `「${f.month || r.month}.${f.day || r.day}」` : '誕生日'}を送りました`, when: ago(r.at), at: r.at });
      });
      (p.comments || []).filter((c) => c.who !== 'me').forEach((c) => {
        const f = st.friend(c.who);
        if (f) out.push({ key: `c${c.id}`, who: f, text: `がコメントしました:「${c.text}」`, when: ago(c.at), at: c.at });
      });
    });
    st.friends.filter((f) => daysUntil(f.month, f.day) === 0).forEach((f) =>
      out.push({ key: `b${f.id}`, who: f, text: 'の誕生日！寄せ書きを送ろう', when: '今日', go: mem(f.id) }));
    st.pokes.forEach((k) => { const f = st.friend(k.from); if (f) out.push({ key: `k${k.from}${k.at}`, who: f, text: 'からつつかれてます', when: ago(k.at), at: k.at, go: () => nav.open({ kind: 'chat', id: f.id }) }); });
    if (st.live) {
      const add = () => nav.open({ kind: 'addFriend' });
      st.live.requests.forEach((f) => out.push({ key: `q${f.id}`, who: f, text: 'から友達申請が届いています', when: ago(f.at), at: f.at, go: add }));
      st.live.missed.forEach((c) => out.push({ key: `m${c.id}`, who: c.from, text: `が${c.group ? `「${c.group.name}」の` : ''}遠隔リンクに呼んでいました。チャットから呼び返せます`, when: ago(c.at), at: c.at, go: () => nav.open({ kind: 'chat', id: c.group?.id ?? c.from.id }) }));
      st.live.near.hits.forEach((h) => out.push({ key: `h${h.from.id}`, who: h.from, text: 'が近くにいたかも', when: ago(h.at), at: h.at, go: () => nav.open({ kind: 'chat', id: h.from.id }) }));
      st.friends.forEach((f) => out.push({ key: `n${f.id}`, who: f, text: 'と友達になりました', when: ago(f.since), at: f.since }));
      (st.wishes.me ?? []).forEach((w) => {
        const f = st.friend(w.from);
        if (f) out.push({ key: `w${w.id}`, who: f, text: `から誕生日の寄せ書き: ${w.stamp} ${w.text}`, when: ago(w.at), at: w.at });
      });
      // 時刻のないもの（今日の誕生日）をいちばん上に、あとは新しい順
      return out.sort((a, b) => (b.at ?? Infinity) - (a.at ?? Infinity) || 0);
    }
    const F = (id: string) => st.friend(id);
    const fixed: [string, string, string][] = [
      ['ren_r', 'とリンクしてちょうど1年。思い出を見てみよう', '今日'],
      ['hinata.h', 'があなたを友達に追加しました', '昨日'],
    ];
    fixed.forEach(([id, text, when]) => { const f = F(id); if (f) out.push({ key: `f${id}`, who: f, text, when, go: mem(id) }); });
    return out;
  }, [st, nav]);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
      <PageHead title="お知らせ" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 140, gap: 8 }}>
        {!list.length && <Sub style={{ textAlign: 'center', marginTop: 30 }}>まだお知らせはありません</Sub>}
        {list.map((n) => (
          <Pressable key={n.key} onPress={() => { fx.tap(); (n.go ?? (() => nav.open({ kind: 'profile', id: n.who.id })))(); }}
            className="flex-row items-center gap-3 rounded-[22px] border border-border bg-card p-3 active:opacity-80">
            <LinkAvatar f={n.who} size={42} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: C.ink, lineHeight: 20 }}><Text style={{ fontWeight: '800' }}>{n.who.name}</Text>{n.text}</Text>
              <Sub style={{ fontSize: 11 }}>{n.when}</Sub>
            </View>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}
