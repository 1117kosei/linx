import React, { useState } from 'react';
import { Pressable, Text } from 'react-native';
import { fx } from '../fx';
import { useStore } from '../store';
import { C } from '../theme';
import { Sub } from './ui';
import { Button } from './nativecn/Button';
import { Sheet, SheetTitle } from './nativecn/Sheet';
import { Text as UIText } from './nativecn/Text';

/** 自分が写っている投稿を消すボタン。元に戻せないので、必ず一度たしかめる */
export function DeletePost({ id, color = C.muted, onDone }: { id: string; color?: string; onDone?: () => void }) {
  const st = useStore();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const remove = async () => {
    if (busy) return;
    fx.tap();
    setBusy(true);
    const ok = await st.deletePost(id);
    setBusy(false);
    setOpen(false);
    if (!ok) return;
    st.show('投稿を削除しました');
    onDone?.();
  };
  return (
    <>
      <Pressable onPress={() => { fx.tap(); setOpen(true); }} hitSlop={10} accessibilityRole="button" accessibilityLabel="投稿を削除">
        <Text style={{ color, fontSize: 13 }}>削除</Text>
      </Pressable>
      <Sheet open={open} onClose={() => setOpen(false)}>
        <SheetTitle>この投稿を削除しますか？</SheetTitle>
        <Sub style={{ fontSize: 14, lineHeight: 21 }}>消えるのはあなたの投稿だけです。いっしょに撮った人の投稿は残り、あなたの写真も入ったままです。元には戻せません</Sub>
        <Button size="lg" variant="destructive" disabled={busy} onPress={remove}><UIText>{busy ? '少し待ってね…' : '削除する'}</UIText></Button>
        <Button size="lg" variant="outline" onPress={() => setOpen(false)}><UIText>やめる</UIText></Button>
      </Sheet>
    </>
  );
}
