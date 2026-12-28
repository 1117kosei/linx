import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, Share, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../store';
import { useNav } from '../nav';
import { C } from '../theme';
import { fx } from '../fx';
import { Avatar, Sub } from '../components/ui';
import { QR, ScanQR } from '../components/QR';
import { HANDLE } from '../components/BirthdayPicker';
import { Button } from '../components/nativecn/Button';
import { Card } from '../components/nativecn/Card';
import { Input } from '../components/nativecn/Input';
import { Sheet, SheetDescription, SheetTitle } from '../components/nativecn/Sheet';
import { Text as UIText } from '../components/nativecn/Text';
import { Invite, inviteUrl, parseInvite, takeInvite } from '../live/invite';
import { Found, toFriend } from '../live/LiveProvider';
import { PageHead } from './MemoriesScreen';

const OFFLINE = 'サーバーにつながりませんでした';
const requested = (show: (t: string) => void, p: Found, r: 'friend' | 'sent') =>
  show(r === 'friend' ? `${p.name}と友達になりました` : `${p.name}に申請を送りました`);

/** 本物の友達追加: 会ってリンク・ID・QRコード・URL（リンクはその場で、ほかは相手がOKしたら友達） */
export function LiveAddFriendScreen() {
  const st = useStore();
  const live = st.live!;
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');
  const [found, setHit] = useState<Found | null | undefined>(undefined); // undefined=まださがしていない
  // 申請したあと相手がOKしたら、この画面のままでも「友達」に変わる
  const hit: typeof found = found && st.friends.some((f) => f.id === found.id) ? { ...found, status: 'friend' } : found;
  const [invite, setInvite] = useState<Invite | null>(null);
  const [scan, setScan] = useState(false);
  const url = inviteUrl({ kind: 'add', value: live.invite });
  // QRコードを見せている間に申請が届いたら、OKのボタンがある一番上まで戻す
  const list = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const waiting = useRef(live.requests.length);
  useEffect(() => {
    if (live.requests.length > waiting.current) list.current?.scrollTo({ y: 0, animated: true });
    waiting.current = live.requests.length;
  }, [live.requests.length]);

  const search = async () => {
    const i = parseInvite(q);
    if (i) { setInvite(i); setQ(''); return; }
    const h = q.trim().replace(/^@/, '').toLowerCase();
    if (!HANDLE.test(h)) { setHit(null); return; }
    try { setHit(await live.find(h)); } catch { st.show(OFFLINE); }
  };
  const share = async () => {
    fx.tap();
    try {
      await Share.share({ message: `Linxで友達になろう！ ${url}` });
    } catch (e) {
      if ((e as Error).name === 'AbortError') return; // 送るのをやめた
      try {
        if (Platform.OS !== 'web') throw e;
        await navigator.clipboard.writeText(url);
        st.show('招待URLをコピーしました');
      } catch {
        st.show('ここでは送れません。QRコードを見せてね');
      }
    }
  };
  const add = async (p: Found) => {
    fx.pop();
    try {
      const r = await live.request(p.id);
      setHit({ ...p, status: r });
      requested(st.show, p, r);
    } catch { st.show(OFFLINE); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
      <PageHead title="友達を追加" />
      <ScrollView ref={list} contentContainerStyle={{ padding: 16, paddingBottom: 140, gap: 14 }} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => nav.openLink()} className="gap-1 rounded-[22px] border border-primary bg-primary/10 p-4 active:opacity-80">
          <Text style={{ color: C.ink, fontSize: 17, fontWeight: '800' }}>会ったら、リンクして友達になる</Text>
          <Sub>スマホを重ねて振るだけ。その場で友達になれて、一緒に写真も撮れます</Sub>
        </Pressable>

        {live.requests.map((f) => (
          <Card key={f.id} className="flex-row items-center gap-3 p-3">
            <Avatar f={f} size={44} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: C.ink, fontWeight: '800' }}>{f.name}</Text>
              <Sub>@{f.handle} から友達申請</Sub>
            </View>
            <Button size="sm" variant="ghost" onPress={() => live.answer(f.id, false)}><UIText>ことわる</UIText></Button>
            <Button size="sm" onPress={() => { fx.pop(); live.answer(f.id, true); }}><UIText>OK</UIText></Button>
          </Card>
        ))}

        <Card className="gap-3 p-4">
          <Text style={{ color: C.ink, fontWeight: '800' }}>IDかURLで追加</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Input value={q} onChangeText={(t) => { setQ(t); setHit(undefined); }} placeholder="@ID か招待URL" autoCapitalize="none" autoCorrect={false} className="flex-1" onSubmitEditing={search} returnKeyType="search" />
            <Button disabled={!q.trim()} onPress={() => { fx.tap(); search(); }}><UIText>さがす</UIText></Button>
          </View>
          {hit === null && <Sub>見つかりませんでした。IDをもう一度たしかめてね</Sub>}
          {hit && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Avatar f={toFriend(hit)} size={44} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: C.ink, fontWeight: '800' }}>{hit.name}</Text>
                <Sub>@{hit.handle}{hit.status === 'none' ? ' ・ 相手がOKすると友達に' : ''}</Sub>
              </View>
              {hit.status === 'none' || hit.status === 'received' ? <Button size="sm" onPress={() => add(hit)}><UIText>{hit.status === 'received' ? 'OKする' : '申請する'}</UIText></Button>
                : <Sub>{hit.status === 'me' ? 'あなた' : hit.status === 'friend' ? '友達' : '申請中'}</Sub>}
            </View>
          )}
        </Card>

        <Card className="gap-3 p-4">
          <Text style={{ color: C.ink, fontWeight: '800' }}>QRコードで追加</Text>
          {scan ? <ScanQR onClose={() => setScan(false)} onFound={(i) => { setScan(false); setInvite(i); }} /> : (
            <>
              <QR text={url} />
              <Text style={{ color: C.ink, fontWeight: '800', textAlign: 'center' }}>@{st.me.handle}</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button variant="outline" className="flex-1 px-2" onPress={() => { fx.tap(); setScan(true); }}><UIText className="text-sm">相手のを読む</UIText></Button>
                <Button variant="outline" className="flex-1 px-2" onPress={share}><UIText className="text-sm">招待URLを送る</UIText></Button>
              </View>
              <Sub>QRコードや招待URLから来た人は、あなたがOKすると友達になります</Sub>
            </>
          )}
        </Card>
      </ScrollView>
      {invite && <InviteSheet invite={invite} onClose={() => setInvite(null)} />}
    </View>
  );
}

/** 招待URLやQRコードから来たとき: だれに送るかを見せてから友達申請する。相手から届いていたら、その場で友達になる */
function InviteSheet({ invite, onClose }: { invite: Invite; onClose: () => void }) {
  const st = useStore();
  const live = st.live!;
  const nav = useNav();
  const [p, setP] = useState<Found | null | undefined>(undefined);
  useEffect(() => {
    if (invite.kind === 'link') { onClose(); nav.openLink(invite.value); return; }
    live.findInvite(invite.value).then(setP, () => { st.show(OFFLINE); onClose(); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invite]);
  if (p === undefined) return null;
  const can = p && (p.status === 'none' || p.status === 'received');
  const title = !p ? 'この招待は使えません'
    : p.status === 'none' ? `${p.name}に友達申請を送りますか？`
    : p.status === 'received' ? `${p.name}と友達になりますか？`
    : p.status === 'sent' ? `${p.name}に申請中です`
    : p.status === 'me' ? 'これはあなたの招待です' : `${p.name}とはもう友達です`;
  return (
    <Sheet open onClose={onClose}>
      {p && <View style={{ alignItems: 'center' }}><Avatar f={toFriend(p)} size={84} /></View>}
      <SheetTitle className="text-center">{title}</SheetTitle>
      {p && <SheetDescription className="text-center">@{p.handle}{p.status === 'none' || p.status === 'sent' ? ' ・ 相手がOKすると友達に' : ''}</SheetDescription>}
      {can && (
        <Button size="lg" onPress={async () => {
          fx.pop();
          try { requested(st.show, p, await live.request(p.id)); } catch { st.show(OFFLINE); }
          onClose();
        }}><UIText>{p.status === 'received' ? '友達になる' : '申請する'}</UIText></Button>
      )}
      <Button variant="outline" onPress={onClose}><UIText>{can ? 'やめておく' : 'とじる'}</UIText></Button>
    </Sheet>
  );
}

/** 招待URLからアプリを開いたとき（ログインや登録のあと）に1回だけ出す */
export function OpenedInvite() {
  const [invite, setInvite] = useState<Invite | null>(null);
  useEffect(() => { setInvite(takeInvite()); }, []);
  return invite ? <InviteSheet invite={invite} onClose={() => setInvite(null)} /> : null;
}
