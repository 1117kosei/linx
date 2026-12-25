import { useState } from 'react';

/** 書きかけのメッセージ（アプリを閉じるまで覚えておく）。チャットからプロフィールや思い出を開いて戻っても消えないように */
const drafts: Record<string, string> = {};

export function useDraft(id: string): [string, (text: string) => void] {
  const [text, setText] = useState(drafts[id] ?? '');
  return [text, (t) => { drafts[id] = t; setText(t); }];
}
