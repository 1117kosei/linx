import React, { useState } from 'react';
import { Pressable, Text } from 'react-native';
import type { Post } from '../data';
import { fx } from '../fx';
import type { ReportKind } from '../live/LiveProvider';
import { useStore } from '../store';
import { Button } from './nativecn/Button';
import { Input } from './nativecn/Input';
import { Sheet, SheetDescription, SheetTitle } from './nativecn/Sheet';
import { Text as UIText } from './nativecn/Text';

const REASONS = ['いじめ・嫌がらせ', '性的な内容', '暴力や危険なこと', 'なりすまし・勝手にのせた写真', 'そのほか'];

/** 通報の中身（Sheet の中に置く）。理由を1つ押すと送る */
export function ReportForm({ kind, id, name, onClose }: { kind: Exclude<ReportKind, 'contact'>; id: string; name?: string; onClose: () => void }) {
  const st = useStore();
  const [busy, setBusy] = useState(false);
  const what = kind === 'post' ? 'この投稿' : kind === 'comment' ? 'このコメント' : `${name}`;
  const send = async (reason: string) => {
    if (busy) return;
    fx.tap();
    setBusy(true);
    const ok = await st.live!.report(kind, id, reason);
    setBusy(false);
    if (!ok) return;
    onClose();
    st.show(kind === 'person' ? '通報しました。内容を確認します' : '通報しました。もう表示しません');
  };
  return (
    <>
      <SheetTitle>{`${what}を通報する`}</SheetTitle>
      <SheetDescription>Linxの運営にだけ届きます。だれが通報したかは、相手に知らせません</SheetDescription>
      {REASONS.map((r) => <Button key={r} variant="outline" disabled={busy} onPress={() => send(r)}><UIText>{r}</UIText></Button>)}
      <Button variant="ghost" onPress={onClose}><UIText>やめる</UIText></Button>
    </>
  );
}

/** 友達の投稿の「通報」 */
export function ReportPost({ post, color }: { post: Post; color: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable onPress={() => { fx.tap(); setOpen(true); }} hitSlop={10} accessibilityRole="button" accessibilityLabel="この投稿を通報する"><Text style={{ color, fontSize: 13 }}>通報</Text></Pressable>
      <Sheet open={open} onClose={() => setOpen(false)}><ReportForm kind="post" id={post.id} onClose={() => setOpen(false)} /></Sheet>
    </>
  );
}

/** お問い合わせ（設定の Sheet の中） */
export function ContactForm({ onClose }: { onClose: () => void }) {
  const st = useStore();
  const [text, setText] = useState('');
  const [state, setState] = useState<'write' | 'busy' | 'done'>('write');
  const send = async () => {
    if (!text.trim() || state !== 'write') return;
    fx.tap();
    setState('busy');
    setState(await st.live!.report('contact', null, '', text) ? 'done' : 'write');
  };
  if (state === 'done') return (
    <>
      <SheetTitle>送りました</SheetTitle>
      <SheetDescription>返事が必要なときは、登録したメールアドレスに送ります</SheetDescription>
      <Button onPress={onClose}><UIText>とじる</UIText></Button>
    </>
  );
  return (
    <>
      <SheetTitle>お問い合わせ</SheetTitle>
      <SheetDescription>困っていることや、直してほしいことを書いてください</SheetDescription>
      <Input value={text} onChangeText={setText} multiline maxLength={1000} placeholder="ここに書く" className="h-32 py-3" style={{ textAlignVertical: 'top' }} />
      <Button disabled={!text.trim() || state === 'busy'} onPress={send}><UIText>送る</UIText></Button>
      <Button variant="ghost" onPress={onClose}><UIText>もどる</UIText></Button>
    </>
  );
}

/** アカウントの削除（設定の Sheet の中）。取り消せないので、2回押してもらう */
export function DeleteAccount({ onClose }: { onClose: () => void }) {
  const st = useStore();
  const [state, setState] = useState<'ask' | 'sure' | 'busy'>('ask');
  const go = async () => {
    fx.tap();
    if (state === 'ask') { setState('sure'); return; }
    setState('busy');
    if (await st.live!.deleteAccount()) return; // 消えると、はじめの画面に戻る
    setState('ask');
    st.show('最後まで消せませんでした。もう一度ためしてね');
  };
  return (
    <>
      <SheetTitle>アカウントを削除</SheetTitle>
      <SheetDescription>{'あなたの写真・投稿・コメント・チャット・寄せ書き・友達のつながりが、すべて消えます。元には戻せません。\n友達が撮った写真は、友達の投稿に残ります。'}</SheetDescription>
      <Button variant="outline" disabled={state === 'busy'} onPress={go}><UIText className="text-destructive">{state === 'busy' ? '消しています…' : state === 'sure' ? 'もう一度押すと、すべて消えます' : '削除する'}</UIText></Button>
      <Button variant="ghost" disabled={state === 'busy'} onPress={onClose}><UIText>やめる</UIText></Button>
    </>
  );
}
