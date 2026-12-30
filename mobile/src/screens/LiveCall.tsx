import React, { useEffect } from 'react';
import { Platform, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../store';
import { useNav } from '../nav';
import { C } from '../theme';
import { fx, linkSound } from '../fx';
import type { Friend } from '../data';
import { Sub } from '../components/ui';
import { Button } from '../components/nativecn/Button';
import { Text as UIText } from '../components/nativecn/Text';
import { homeUrl } from '../live/invite';
import { canVideo } from '../live/webrtc';
import { Calling } from './RemoteLink';
import { s } from './LinkFlow';

/** 呼んでいるあいだの画面。Web版は、Linxを閉じている相手のスマホを鳴らせないので、LINEなどで知らせられるようにする */
export function FarCalling({ fs, group, status, onClose }: { fs: Friend[]; group?: string; status: 'calling' | 'declined' | 'left'; onClose: () => void }) {
  const st = useStore();
  const name = group ? 'みんな' : fs[0]?.name ?? '';
  const tell = async () => {
    fx.tap();
    const text = `いま遠隔リンクしよう！Linxを開いてね ${homeUrl()}`;
    try {
      await Share.share({ message: text });
    } catch (e) {
      if ((e as Error).name === 'AbortError') return; // 送るのをやめた
      try {
        if (Platform.OS !== 'web') throw e;
        await navigator.clipboard.writeText(text);
        st.show('さそう文をコピーしました');
      } catch {
        st.show('ここでは送れません');
      }
    }
  };
  if (status !== 'calling') {
    return (
      <View style={{ flex: 1, justifyContent: 'center', gap: 18 }}>
        <Text style={s.big}>{status === 'declined' ? `${name}${group ? '' : 'は'}、今は出られないみたい` : group ? `${group}の\n遠隔リンクが終わりました` : `${name}との遠隔リンクが終わりました`}</Text>
        <Sub style={{ textAlign: 'center', fontSize: 13 }}>{status === 'declined' ? 'また今度さそってみよう' : 'まだ投稿していないので、今日はもう一度呼べます'}</Sub>
        <Button size="lg" variant="outline" onPress={onClose}><UIText>とじる</UIText></Button>
      </View>
    );
  }
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18 }}>
      {fs.length > 0 && <Calling fs={fs} />}
      <Text style={s.big}>{group || name}を呼んでいます…</Text>
      <Sub style={{ textAlign: 'center', fontSize: 13, lineHeight: 20 }}>{group ? '1人でも出ると、カメラの画面になります。' : `${name}がLinxを開くと、すぐに出られます。`}{'\n'}閉じているときは鳴らないので、LINEなどで知らせてね</Sub>
      <Button size="lg" className="self-stretch" onPress={tell}><UIText>LINEなどで知らせる</UIText></Button>
      <Button variant="ghost" onPress={onClose}><UIText className="text-muted-foreground">やめる</UIText></Button>
    </View>
  );
}

/** 遠隔リンクがかかってきた: どの画面にいても、いちばん上に出す。相手がLINEなどに行っている間も、10分は出られる */
export function IncomingCall() {
  const st = useStore();
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const { calls, refreshCalls, decline } = st.live!;
  const c = calls[0];
  const id = c?.id, here = !!c?.here;
  // 相手がやめたり閉じたりしたのを見のがさない
  useEffect(() => {
    if (!id) return;
    const t = setInterval(refreshCalls, 4000);
    return () => clearInterval(t);
  }, [id, refreshCalls]);
  useEffect(() => {
    if (!id || !here) return;
    linkSound(2);
    const t = setInterval(() => linkSound(2), 3000);
    return () => clearInterval(t);
  }, [id, here]);
  if (!c) return null;
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: C.bg, zIndex: 60, paddingHorizontal: 20, paddingTop: insets.top + 20, paddingBottom: insets.bottom + 24 }]} accessibilityViewIsModal>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18 }}>
        <Calling fs={[c.from]} />
        <Text style={s.big} accessibilityRole="alert">{c.from.name}が{'\n'}{c.group ? `「${c.group.name}」の\n` : ''}遠隔リンクに呼んでいます</Text>
        <Sub style={{ textAlign: 'center', fontSize: 13, lineHeight: 20 }}>{canVideo() ? '出ると、おたがいの顔と声がつながります' : `出ると${c.group ? 'みんな' : '2人'}のカメラがついて、\n離れたまま同時に撮れます。声はつながりません`}{here ? '' : `\n今は${c.from.name}の画面が閉じています。出て待っていると、戻ってきたときに撮れます`}</Sub>
      </View>
      <View style={{ gap: 10 }}>
        <Button size="lg" onPress={() => { fx.tap(); nav.openRemote(c.group?.id ?? c.from.id, c.id, !!c.group); }}><UIText>出る</UIText></Button>
        <Button variant="ghost" onPress={() => { fx.tap(); decline(c.id, !!c.group); }}><UIText className="text-muted-foreground">今は出られない</UIText></Button>
      </View>
    </View>
  );
}
