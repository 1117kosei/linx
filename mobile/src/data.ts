import { PALETTE } from './theme';

export type Friend = {
  id: string;
  name: string;
  handle: string;
  color: string;
  month: number;
  day: number;
  close: boolean;
  /** プロフィール写真（なければ色＋頭文字） */
  photo?: string;
  bio?: string;
  /** 友達になった時刻（本物のサーバーのときだけ） */
  since?: number;
  /** 本人がえらんだピン留め（本物のサーバーのときだけ） */
  pins?: { id: string; title: string; dayOffset: number; photo: Photo }[];
};

/** 反応の形。birth=誕生日の数字。heart と star は前の版で送られたもの（数字にして見せる） */
export type Shape = 'heart' | 'star' | 'birth';

/** 誕生日の人への寄せ書き。当日なら届き、前なら当日に届くよう予約 */
/** 寄せ書きに添えられる写真の枚数と、言葉の長さの上限（サーバーの add_wish と同じ） */
export const WISH_SHOTS = 6, WISH_TEXT = 200;
/** 誕生日のアルバムにまとめられる枚数（サーバーの post_album と同じ） */
export const ALBUM_SHOTS = 10;
export type Wish = {
  id: string; from: string; stamp: string; text: string; at?: number;
  /** 添えた思い出の写真（ふたりで撮ったもの）。誕生日の本人と、書いた人にだけ見える */
  shots?: LinkRecord[];
};

/** 誕生日の数字の反応。x, y=写真の左上を0、右下を1とした場所。month, day=友達でない人から届いたとき用 */
export type Reaction = { who: string; shape: Shape; x?: number; y?: number; month?: number; day?: number; at?: number };
export type Comment = { id: string; who: string; text: string; at?: number };

/** 写真: 自分で撮った写真（uri）以外はダミーの絵 */
export type Photo =
  | { kind: 'placeholder'; seed: number; face?: boolean }
  | { kind: 'uri'; uri: string }
  /** 友達の裏。まだ内カメでいっしょに撮っていないので見られない */
  | { kind: 'locked' }
  | { kind: 'composite'; parts: Photo[]; labels?: string[]; side?: boolean };

/** 見本データの裏（内カメ）: 写っている人の順に、その人の顔を並べる */
const FACE_OF: Record<string, number> = { me: 0, yui_yui: 1, 'haruto.k': 2, 'mio.mio': 3, ren_r: 4, sakura_0412: 5, sota88: 0, 'hinata.h': 3, kaito_k: 2, 'aoi.a': 5, itsuki_i: 4, riku_r: 0 };
export const sampleBack = (ids: string[]): Photo => ({ kind: 'composite', parts: ids.map((id) => ({ kind: 'placeholder', seed: FACE_OF[id] ?? 1, face: true })) });

/** 裏のうち、まだ見られない人の分だけを暗くする（デモ用。本物はサーバーが写真を渡さない）。見られるのは、内カメでいっしょに撮った人と、自分が写っている投稿 */
export const lockBacks = (posts: Post[]): Post[] => {
  const who = (p: Post) => [p.from, ...p.with];
  // 見本では、みおとはるとは前に内カメでいっしょに撮ったことにする
  const lit = new Set(['mio.mio', 'haruto.k', ...posts.filter((p) => p.back && who(p).includes('me')).flatMap(who)]);
  return posts.map((p) => (p.back?.kind === 'composite' && !who(p).includes('me')
    ? { ...p, back: { ...p.back, parts: p.back.parts.map((x, i): Photo => (lit.has(who(p)[i]) ? x : { kind: 'locked' })) } } : p));
};

export type Post = {
  id: string;
  from: string;
  with: string[];
  title: string;
  text: string;
  dayOffset: number;
  minutesAgo: number;
  photo: Photo;
  /** 裏（内カメも撮った人の写真。撮らなかった人は photo と同じ写真）。だれも撮っていなければ空。「今日」を裏返すと見える。並びは photo と同じ */
  back?: Photo;
  /** photo の並びの人。空なら from, with の順（写真がない人がいるときだけ、本物のサーバーが入れる） */
  cast?: string[];
  reactions: Reaction[];
  comments?: Comment[];
  /** 誕生日の人が、友達と撮った写真を何枚かまとめて1人で出した投稿。with=その写真に写っている友達。photo は1枚目と同じ */
  album?: { photo: Photo; with: string[] }[];
  /** 遠隔リンク（会わずに電話みたいに呼んで同時に撮った）。リンク回数・Skyの星には数えない */
  remote?: boolean;
  /** グループ遠隔リンクで撮ったときのグループ */
  groupId?: string;
};

export type LinkRecord = {
  id: string;
  with: string;
  dayOffset: number;
  title: string;
  group?: string;
  photo?: Photo;
  /** この写真の投稿（消すときに使う） */
  postId?: string;
  /** 遠隔リンクで撮ったもの（思い出の画面だけに入る。リンク回数には数えない） */
  remote?: boolean;
};

export type Anniversary = { id: string; who: string; title: string; month: number; day: number; emoji: string };
/** from が 'system' のものは、まん中に小さく出すお知らせ（グループを作りました など） */
export type ChatMessage = { id: string; from: string; text: string };
/** チャットのグループ。members に自分は入れない。メッセージは chats[id] に入る */
export type Group = { id: string; name: string; members: string[] };
/** グループの人数の上限（自分も入れて） */
export const GROUP_MAX = 8;

/** 毎回同じダミーデータになるように、決まった並びの乱数 */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const randInt = (r: () => number, a: number, b: number) => a + Math.floor(r() * (b - a + 1));

let idc = 0;
export const uid = () => `${Date.now().toString(36)}${(idc++).toString(36)}`;

// ---------- 日付 ----------
export const today = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};
export const dateOf = (offset: number) => {
  const d = today();
  d.setDate(d.getDate() - offset);
  return d;
};
export const shortDate = (offset: number) => {
  const d = dateOf(offset);
  return `${d.getMonth() + 1}.${d.getDate()}`;
};
export const longDate = (offset: number) => {
  const d = dateOf(offset);
  return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`;
};
/** 次の誕生日まであと何日（今日なら0） */
export function daysUntil(month: number, day: number) {
  if (!month) return 365; // 誕生日がわからない人（友達の友達）
  const t = today();
  for (const y of [t.getFullYear(), t.getFullYear() + 1]) {
    const d = new Date(y, month - 1, day);
    if (d >= t) return Math.round((d.getTime() - t.getTime()) / 864e5);
  }
  return 365;
}
export const agoText = (min: number) =>
  min <= 0 ? 'たった今' : min < 60 ? `${min}分前` : min < 1440 ? `${Math.floor(min / 60)}時間前` : `${Math.floor(min / 1440)}日前`;
/**
 * 投稿が「今日」に並んでいるか。撮った次の日の昼12時に消える（夜に撮った写真も、次の朝に見られるように）。自分が写っている投稿は、そのあとも思い出に残る。
 * いちばん長いのは夜0時に撮った36時間で、サーバー（linx_state・remote_state）が友達の投稿を返すのも36時間。長くするときは、サーバーも変えること
 */
export const onToday = (p: Post) => p.dayOffset === 0 || (p.dayOffset === 1 && new Date().getHours() < 12);

// ---------- ダミーデータ ----------
const PAST_TITLES = ['深夜のファミレス', 'フィルム現像しに行った', 'はじめての遠出', '新しいカフェ見つけた', '6時に起きれた',
  '雨のなかのラーメン', '公園でだらだら', 'カラオケ3時間', '古着屋めぐり', '夜の散歩', 'テスト終わった', '鍋パーティー'];

export const ME: Friend = { id: 'me', name: 'あなた', handle: 'you', color: '#7D92FF', month: 4, day: 12, close: false };

/** party=自分の誕生日が今日（デモ版の画面を確かめるとき） */
export function makeSeed(party = false) {
  const names: [string, string, boolean][] = [
    ['ゆい', 'yui_yui', true], ['はると', 'haruto.k', true], ['みお', 'mio.mio', true], ['れん', 'ren_r', true],
    ['そうた', 'sota88', true], ['さくら', 'sakura_0412', false], ['ひなた', 'hinata.h', false], ['かいと', 'kaito_k', false],
    ['りく', 'riku_r', false], ['あおい', 'aoi.a', false], ['ゆうま', 'yuma_y', false], ['こはる', 'koharu', false],
    ['いつき', 'itsuki_i', false], ['しおん', 'shion.s', false], ['まさと', 'masato_m', false], ['すず', 'suzu.z', false],
    ['たいが', 'taiga_t', false], ['ここな', 'kokona', false],
  ];
  const r = rng(42);
  const t = today();
  const friends: Friend[] = names.map(([name, handle, close], i) => ({
    id: handle, name, handle, close, color: PALETTE[i % PALETTE.length],
    month: randInt(r, 1, 12), day: randInt(r, 1, 28),
  }));
  // さくらとりくは今日が誕生日、はるとは2日後
  for (const i of [5, 8]) { friends[i].month = t.getMonth() + 1; friends[i].day = t.getDate(); }
  const in2 = new Date(t); in2.setDate(t.getDate() + 2);
  friends[1].month = in2.getMonth() + 1; friends[1].day = in2.getDate();

  // これまでのリンク（よく会う人ほど多い）
  const links: LinkRecord[] = [];
  friends.forEach((f, i) => {
    const q = rng(1000 + i);
    const n = f.close ? randInt(q, 6, 16) : randInt(q, 0, 4);
    const offs = new Set<number>();
    while (offs.size < n) offs.add(offs.size === 0 ? randInt(q, 2, 20) : randInt(q, 2, 360));
    offs.forEach((o) => links.push({
      id: uid(), with: f.id, dayOffset: o,
      title: q() < 0.5 ? PAST_TITLES[randInt(q, 0, PAST_TITLES.length - 1)] : '',
      photo: { kind: 'placeholder', seed: randInt(q, 0, 99) },
    }));
  });
  links.push({ id: uid(), with: 'mio.mio', dayOffset: 3, title: 'フィルム現像しに行った', group: 'g1', photo: { kind: 'placeholder', seed: 7 } });
  links.push({ id: uid(), with: 'haruto.k', dayOffset: 3, title: 'フィルム現像しに行った', group: 'g1', photo: { kind: 'placeholder', seed: 7 } });

  const P = (seed: number): Photo => ({ kind: 'placeholder', seed });
  // きょうの投稿はリンクして一緒に撮ったものだけ（1人では撮れない）
  // 一緒に撮った写真: 同じ場面（scene）の別の角度を人数分
  const CP = (scene: number, n: number): Photo => ({ kind: 'composite', parts: Array.from({ length: n }, (_, i) => P(scene * 10 + i)) });
  const posts: Post[] = [
    { id: uid(), from: 'yui_yui', with: ['hinata.h'], title: '膝の上の猫', text: 'ひなたの家の猫が初めて膝に乗ってくれた。今日は動けない', dayOffset: 0, minutesAgo: 8, photo: CP(0, 2),
      reactions: [],
      comments: [{ id: uid(), who: 'ren_r', text: 'それは動けないやつ' }, { id: uid(), who: 'hinata.h', text: 'うちの子えらい' }] },
    { id: uid(), from: 'mio.mio', with: ['haruto.k'], title: 'フットサル観戦', text: '', dayOffset: 0, minutesAgo: 120,
      photo: CP(9, 2),
      reactions: [] },
    { id: uid(), from: 'ren_r', with: ['kaito_k', 'sota88'], title: '1曲、弾けた', text: 'スタジオでずっと練習してた曲、3人で最後まで弾けた', dayOffset: 0, minutesAgo: 60, photo: CP(7, 3),
      reactions: [],
      comments: [{ id: uid(), who: 'yui_yui', text: '今度聴かせて！' }] },
    { id: uid(), from: 'aoi.a', with: ['itsuki_i'], title: 'レポート完走', text: '図書館で2人でレポート提出した。ちょっと寝る', dayOffset: 0, minutesAgo: 130, photo: CP(4, 2), reactions: [] },
    { id: uid(), from: 'sakura_0412', with: ['yui_yui', 'mio.mio', 'riku_r'], title: '誕生日ケーキ', text: 'みんなありがとう！', dayOffset: 0, minutesAgo: 200, photo: CP(8, 4),
      reactions: [] },
    // りくは今日が誕生日なので、友達と撮った写真をまとめて1人で出している
    { id: uid(), from: 'riku_r', with: [], title: '', text: '', dayOffset: 0, minutesAgo: 240, photo: CP(3, 2), reactions: [],
      album: [['ren_r', 1], ['hinata.h', 6], ['aoi.a', 8], ['kaito_k', 4], ['sota88', 9], ['itsuki_i', 3]].map(([who, n]) => ({ photo: CP(n as number, 2), with: [who as string] })) },
    { id: uid(), from: 'haruto.k', with: ['ren_r'], title: '夜の散歩', text: '', dayOffset: 1, minutesAgo: 720, photo: CP(1, 2), reactions: [] },
  ];

  posts.filter((p) => !p.album).forEach((p) => { p.back = sampleBack([p.from, ...p.with]); });

  const annivs: Anniversary[] = [
    { id: uid(), who: 'me', title: 'れんと付き合った日', month: 6, day: 14, emoji: '🎡' },
    { id: uid(), who: 'me', title: 'ゆいと出会った日', month: 1, day: 27, emoji: '🍰' },
    { id: uid(), who: 'me', title: '家族の結婚記念日', month: 2, day: 9, emoji: '💍' },
    { id: uid(), who: 'yui_yui', title: '出会った日', month: t.getMonth() + 1, day: Math.min(28, t.getDate() + 8), emoji: '🌱' },
    { id: uid(), who: 'ren_r', title: 'バンド結成', month: t.getMonth() + 1, day: Math.min(28, t.getDate() + 20), emoji: '🎸' },
  ];

  const chats: Record<string, ChatMessage[]> = {
    yui_yui: [{ id: uid(), from: 'yui_yui', text: '今日のファミレスたのしかった！' }, { id: uid(), from: 'me', text: 'また行こ〜' }],
    'haruto.k': [{ id: uid(), from: 'haruto.k', text: '誕生日あと2日だよ' }],
  };

  const groups: Group[] = [{ id: 'g_film', name: 'フィルム部', members: ['mio.mio', 'haruto.k', 'ren_r'] }];
  chats.g_film = [{ id: uid(), from: 'mio.mio', text: '現像できたよ〜！' }, { id: uid(), from: 'ren_r', text: '次いつ撮りに行く？' },
    { id: uid(), from: 'haruto.k', text: '週末は会えないから電話しよ' }];

  const W = (from: string, stamp: string, text: string): Wish => ({ id: uid(), from, stamp, text });
  const wishes: Record<string, Wish[]> = {
    sakura_0412: [W('yui_yui', '🎂', 'さくらおめでとう！今年もいっぱいカフェ行こうね'), W('haruto.k', '🎉', '誕生日おめでとう！素敵な1年に！'),
      W('mio.mio', '💐', 'おめでとう〜！今度写真撮らせて📷'), W('sota88', '🎁', 'おめでとう！ラーメン奢るわ')],
    riku_r: [W('ren_r', '🎶', 'HBD！歌うね🎸'), W('hinata.h', '✨', 'りくおめでとう！')],
  };
  if (party) {
    const say: [string, string, string][] = [['yui_yui', '🎂', '誕生日おめでとう！今年もいっぱいカフェ行こうね'], ['haruto.k', '🎉', 'おめでとう！最高の1年に'], ['mio.mio', '💐', '生まれてきてくれてありがとう'],
      ['ren_r', '🎶', 'HBD！歌うね'], ['sota88', '🎁', 'ラーメンおごるわ'], ['hinata.h', '✨', 'また猫に会いにきて']];
    wishes.me = say.map(([from, stamp, text], i) => {
      const mine = links.filter((l) => l.with === from).slice(0, [3, 2, 1, 1, 0, 0][i]);
      return { ...W(from, stamp, text), shots: mine.map((l, k) => ({ ...l, photo: CP([1, 4, 8, 2, 7, 0][(i + k * 2) % 6], 2) })) };
    });
  }
  return { friends, links, posts, annivs, chats, groups, wishes };
}
