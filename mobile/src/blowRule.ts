export type Blow = {
  /** 息の強さ 0〜1 */ onWind: (w: number) => void;
  onBlown: () => void;
  /** マイクが使えない・許してもらえない */ onFail: () => void;
};
const LOUD = 0.09; // これより大きい音が
const LONG = 380; // これだけ（ミリ秒）続いたら、息とみなす。話し声は大きさが細かく変わるので、続かない

/** 音の大きさ（0〜1）を順に渡すと、息の強さを知らせ、続いたら1回だけ「消えた」と知らせる */
export function BLOW(onWind: (w: number) => void, onBlown: () => void) {
  let since = 0, sent = 0, done = false;
  return (level: number) => {
    if (done) return;
    const t = Date.now(), w = Math.round(Math.max(0, Math.min(1, (level - 0.02) / 0.12)) * 5) / 5;
    if (w !== sent) { sent = w; onWind(w); }
    if (level < LOUD) { since = 0; return; }
    since ||= t;
    if (t - since >= LONG) { done = true; onWind(0); onBlown(); }
  };
}
