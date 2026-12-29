import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { Anniversary, ChatMessage, Friend, GROUP_MAX, Group, LinkRecord, ME, Photo, Post, Wish, makeSeed, uid, today, daysUntil, sampleBack, lockBacks } from './data';
import type { LiveApi } from './live/LiveProvider';

/** つつけない理由: 今日もうつついた・相手が今日もう撮った・相手がつつかれ休み・夜（0〜7時） */
export type PokeWhy = 'done' | 'posted' | 'rest' | 'night';

/** アプリ全体のデータ。サーバーにつながっていれば live/LiveProvider、なければ下の見本データ（アプリを閉じると元に戻る） */
export type Store = {
  /** 本物のサーバーにつながっているときだけある */
  live?: LiveApi;
  friends: Friend[];
  /** 自分のプロフィール（編集できる） */
  me: Friend;
  /** 本物のサーバーでは、保存に失敗すると reject する */
  updateMe: (p: Partial<Friend>) => void | Promise<void>;
  posts: Post[];
  links: LinkRecord[];
  annivs: Anniversary[];
  chats: Record<string, ChatMessage[]>;
  /** チャットのグループ（新しい順） */
  groups: Group[];
  group: (id: string) => Group | undefined;
  /** 作れなかったら null */
  addGroup: (name: string, members: string[]) => Promise<Group | null>;
  renameGroup: (id: string, name: string) => void;
  addMembers: (id: string, members: string[]) => void;
  leaveGroup: (id: string) => void;
  toast: string | null;
  wishes: Record<string, Wish[]>;
  /** プロフィールのピン留め（'a:記念日id' か 'p:投稿id'、最大6個） */
  pins: string[];
  /** Skyの背景に使う自分の写真（null=いつもの夜空） */
  skyBg: string | null;
  setSkyBg: (uri: string | null) => void;
  togglePin: (key: string) => boolean;
  /** 寄せ書きを送る（もう送ってあれば書き直す）。shots=添える写真（その人といっしょに撮ったもの） */
  addWish: (to: string, stamp: string, text: string, shots: LinkRecord[]) => void;
  /** 誕生日の日に、友達と撮った写真を何枚かまとめて「今日」に出す。出せたら true */
  postAlbum: (shots: LinkRecord[]) => Promise<boolean>;
  friend: (id: string) => Friend | undefined;
  history: (id: string) => LinkRecord[];
  names: (ids: string[]) => string;
  postedToday: boolean;
  show: (text: string) => void;
  addLinkPost: (ids: string[], title: string, photo: Photo, selfie?: boolean) => Post;
  /** 遠隔リンク: 投稿だけ作る（links には入れない＝リンク回数・Skyに数えない） */
  addRemotePost: (ids: string[], title: string, photo: Photo, groupId?: string) => Post;
  /** 今日この人ともう遠隔リンクしたか（同じ人とは1日1回まで） */
  remoteToday: (id: string) => boolean;
  /** 遠隔リンクできないときの理由（できるなら null） */
  remoteBlock: (id: string) => string | null;
  /** 遠隔リンクできるようになるまで、あと何回会ってリンクするか（0ならできる） */
  remoteLeft: (id: string) => number;
  /** グループ遠隔リンクできないときの理由（できるなら null）。1対1とは別に数える */
  groupRemoteBlock: (groupId: string) => string | null;
  /** ストーリー用の1枚を作る画面で開いている投稿 */
  shareId: string | null;
  setShareId: (id: string | null) => void;
  /** 自分の誕生日の数字を、写真の at の場所（0〜1）に送る。1人1個で、もう送ってあれば動かす */
  react: (postId: string, at: { x: number; y: number }) => void;
  cancelReaction: (postId: string) => void;
  addFriend: (f: Friend) => void;
  /** お知らせを開いたか（ベルの点を消す） */
  notifSeen: boolean;
  setNotifSeen: (v: boolean) => void;
  addComment: (postId: string, text: string) => void;
  /** 自分の投稿を消す（いっしょに撮った人の投稿は残る）。消せたら true */
  deletePost: (postId: string) => Promise<boolean>;
  addAnniversary: (a: Omit<Anniversary, 'id' | 'who'>) => void;
  send: (to: string, text: string) => void;
  /** 友達をつつく（相手に「◯◯からつつかれてます」と届く） */
  poke: (id: string) => void;
  /** つつけない理由。null=つつける、undefined=まだわからない */
  pokeWhy: (id: string) => PokeWhy | null | undefined;
  /** つつかれた記録（新しい順、3日前まで） */
  pokes: { from: string; at: number; today: boolean }[];
  /** 今日はつつかれ休み（次の日に自然に終わる） */
  pokeRest: boolean;
  setPokeRest: (on: boolean) => void;
  /** チャットのメッセージも通知するか */
  chatPush: boolean;
  setChatPush: (on: boolean) => void;
  /** 誕生日の数字の送り方を見せ終わったか（1回送るまで出す） */
  birthTaught: boolean;
  setBirthTaught: (v: boolean) => void;
};

/** 会ってリンクした回数がこの数になると、その人と遠隔リンク（電話しながら撮る）ができるようになる */
export const REMOTE_UNLOCK = 1;

export const Ctx = createContext<Store | null>(null);

export function DemoProvider({ children }: { children: React.ReactNode }) {
  // デモ版をアドレスの最後に #birthday を付けて開くと、今日が自分の誕生日になる
  const party = useMemo(() => (globalThis as { location?: { hash?: string } }).location?.hash === '#birthday', []);
  const seed = useMemo(() => makeSeed(party), [party]);
  const [friends, setFriends] = useState(seed.friends);
  const addFriend = useCallback((f: Friend) => setFriends((fs) => (fs.some((x) => x.id === f.id) ? fs : [...fs, f])), []);
  const [notifSeen, setNotifSeen] = useState(false);
  const [posts, setPosts] = useState(seed.posts);
  const [links, setLinks] = useState(seed.links);
  const [annivs, setAnnivs] = useState(seed.annivs);
  const [chats, setChats] = useState(seed.chats);
  const [groups, setGroups] = useState(seed.groups);
  const [wishes, setWishes] = useState(seed.wishes);
  // 最初は最近リンクして撮った写真を3枚ピン留めしておく（記念日はピン留めしない）
  const [skyBg, setSkyBg] = useState<string | null>(null);
  const [pins, setPins] = useState<string[]>(() => seed.links.filter((l) => l.photo).sort((a, b) => a.dayOffset - b.dayOffset).filter((l, i, ls) => !l.group || ls.findIndex((x) => x.group === l.group) === i).slice(0, 3).map((l) => `l:${l.id}`));
  const togglePin = useCallback((key: string) => {
    if (pins.includes(key)) { setPins(pins.filter((k) => k !== key)); return true; }
    if (pins.length >= 6) return false;
    setPins([...pins, key]);
    return true;
  }, [pins]);
  const [toast, setToast] = useState<string | null>(null);
  const [birthTaught, setBirthTaught] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [me, setMe] = useState<Friend>({ ...ME, ...(party && { month: today().getMonth() + 1, day: today().getDate() }), bio: '写真と記念日が好き。会ったらリンクしよ' });
  const updateMe = useCallback((p: Partial<Friend>) => setMe((m) => ({ ...m, ...p })), []);
  const friend = useCallback((id: string) => (id === 'me' ? me : friends.find((f) => f.id === id)), [friends, me]);
  const history = useCallback(
    (id: string) => links.filter((l) => l.with === id).sort((a, b) => a.dayOffset - b.dayOffset),
    [links],
  );
  const names = useCallback(
    (ids: string[]) => {
      const fs = ids.map(friend).filter((f): f is Friend => !!f);
      if (fs.length <= 3) return fs.map((f) => f.name).join('・');
      return `${fs.slice(0, 2).map((f) => f.name).join('・')}ほか${fs.length - 2}人`;
    },
    [friend],
  );

  const show = useCallback((text: string) => {
    setToast(text);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 2200);
  }, []);

  const addLinkPost = useCallback((ids: string[], title: string, photo: Photo, selfie = false) => {
    const group = ids.length > 1 ? uid() : undefined;
    const postId = uid();
    setLinks((ls) => [...ls, ...ids.map((id) => ({ id: uid(), with: id, dayOffset: 0, title, group, photo, postId }))]);
    const post: Post = { id: postId, from: 'me', with: ids, title, text: '', dayOffset: 0, minutesAgo: 0, photo, back: selfie ? sampleBack(['me', ...ids]) : undefined, reactions: [] };
    setPosts((ps) => [post, ...ps]);
    // デモ: 少しすると友達から反応が届く（サーバーができたら本物に置き換え）
    const others = friends.filter((f) => !ids.includes(f.id)).sort(() => Math.random() - 0.5).slice(0, 3);
    others.forEach((f, i) => setTimeout(() => {
      setPosts((ps) => ps.map((p) => (p.id === post.id ? { ...p, reactions: [...p.reactions, { who: f.id, shape: 'birth', x: 0.2 + Math.random() * 0.6, y: 0.15 + Math.random() * 0.7 }] } : p)));
    }, 5000 + i * 4000));
    return post;
  }, [friends]);
  const addRemotePost = useCallback((ids: string[], title: string, photo: Photo, groupId?: string) => {
    const post: Post = { id: uid(), from: 'me', with: ids, title, text: '', dayOffset: 0, minutesAgo: 0, photo, reactions: [], remote: true, groupId };
    setPosts((ps) => [post, ...ps]);
    return post;
  }, []);
  const remoteLeft = useCallback((id: string) => Math.max(0, REMOTE_UNLOCK - links.filter((l) => l.with === id).length), [links]);
  const remoteToday = useCallback((id: string) => posts.some((p) => p.remote && !p.groupId && p.dayOffset === 0 && (p.with.includes(id) || p.from === id)), [posts]);
  const remoteBlock = useCallback((id: string) => {
    const f = id === 'me' ? me : friends.find((x) => x.id === id);
    const left = remoteLeft(id);
    if (left > 0) return `${f?.name ?? ''}とは、あと${left}回会ってリンクすると遠隔リンクできます`;
    if (remoteToday(id)) return `${f?.name ?? ''}とは今日もう遠隔リンクしました（1日1回まで）`;
    return null;
  }, [remoteLeft, remoteToday, friends, me]);
  const groupRemoteBlock = useCallback((groupId: string) => {
    const g = groups.find((x) => x.id === groupId);
    if (!g) return 'グループが見つかりません';
    if (g.members.filter((id) => !remoteLeft(id)).length < 2) return `会って${REMOTE_UNLOCK}回リンクした人が2人いると、グループで遠隔リンクできます`;
    if (posts.some((p) => p.remote && p.groupId === groupId && p.dayOffset === 0)) return '今日はもう遠隔リンクしました（1日1回まで）';
    return null;
  }, [groups, posts, remoteLeft]);
  const [shareId, setShareId] = useState<string | null>(null);

  /** 1人1個まで。送り直すと、そこへ動く */
  const react = useCallback(
    (postId: string, at: { x: number; y: number }) => {
      setPosts((ps) => ps.map((p) => (p.id === postId
        ? { ...p, reactions: [...p.reactions.filter((r) => r.who !== 'me'), { who: 'me', shape: 'birth', ...at }] }
        : p)));
    },
    [],
  );
  const cancelReaction = useCallback((postId: string) => {
    setPosts((ps) => ps.map((p) => (p.id === postId ? { ...p, reactions: p.reactions.filter((r) => r.who !== 'me') } : p)));
  }, []);

  const deletePost = useCallback(async (postId: string) => {
    const gone = links.filter((l) => l.postId === postId).map((l) => `l:${l.id}`);
    setPosts((ps) => ps.filter((p) => p.id !== postId));
    setLinks((ls) => ls.filter((l) => l.postId !== postId));
    setPins((ks) => ks.filter((k) => !gone.includes(k)));
    return true;
  }, [links]);

  const addComment = useCallback((postId: string, text: string) => {
    setPosts((ps) => ps.map((p) => (p.id === postId ? { ...p, comments: [...(p.comments || []), { id: uid(), who: 'me', text }] } : p)));
  }, []);

  const addAnniversary = useCallback((a: Omit<Anniversary, 'id' | 'who'>) => {
    setAnnivs((as) => [...as, { ...a, id: uid(), who: 'me' }]);
  }, []);
  const send = useCallback((to: string, text: string) => {
    setChats((c) => ({ ...c, [to]: [...(c[to] || []), { id: uid(), from: 'me', text }] }));
  }, []);

  // 見本では、みおからつつかれている。夜の決まりは見本では使わない
  const [poked, setPoked] = useState<string[]>([]);
  const [pokeRest, setPokeRest] = useState(false);
  const [chatPush, setChatPush] = useState(true);
  const pokes = useMemo(() => [{ from: 'mio.mio', at: Date.now() - 36e5, today: true }], []);
  const poke = useCallback((id: string) => { setPoked((p) => [...p, id]); show(`${friend(id)?.name ?? ''}をつつきました`); }, [friend, show]);
  const pokeWhy = useCallback((id: string): PokeWhy | null => (poked.includes(id) ? 'done' : posts.some((p) => p.from === id && p.dayOffset === 0 && !p.album) ? 'posted' : null), [poked, posts]);

  const group = useCallback((id: string) => groups.find((g) => g.id === id), [groups]);
  const notice = useCallback((to: string, text: string) => {
    setChats((c) => ({ ...c, [to]: [...(c[to] || []), { id: uid(), from: 'system', text }] }));
  }, []);
  const addGroup = useCallback(async (name: string, members: string[]) => {
    const g: Group = { id: `g_${uid()}`, name: name || names(members), members: members.slice(0, GROUP_MAX - 1) };
    setGroups((gs) => [g, ...gs]);
    notice(g.id, `${names(g.members)}とのグループを作りました`);
    return g;
  }, [names, notice]);
  const renameGroup = useCallback((id: string, name: string) => {
    setGroups((gs) => gs.map((g) => (g.id === id ? { ...g, name } : g)));
    notice(id, `グループの名前を「${name}」にしました`);
  }, [notice]);
  const addMembers = useCallback((id: string, members: string[]) => {
    setGroups((gs) => gs.map((g) => (g.id === id ? { ...g, members: [...new Set([...g.members, ...members])].slice(0, GROUP_MAX - 1) } : g)));
    notice(id, `${names(members)}が入りました`);
  }, [names, notice]);
  const leaveGroup = useCallback((id: string) => {
    setGroups((gs) => gs.filter((g) => g.id !== id));
    setChats((c) => { const { [id]: _, ...rest } = c; return rest; });
  }, []);

  const addWish = useCallback((to: string, stamp: string, text: string, shots: LinkRecord[]) => {
    setWishes((w) => ({ ...w, [to]: [{ id: uid(), from: 'me', stamp, text, shots }, ...(w[to] || []).filter((x) => x.from !== 'me')] }));
  }, []);

  const postAlbum = useCallback(async (shots: LinkRecord[]) => {
    const album = shots.map((x) => ({ photo: x.photo!, with: x.group ? links.filter((l) => l.group === x.group).map((l) => l.with) : [x.with] }));
    setPosts((ps) => [{ id: uid(), from: 'me', with: [], title: '', text: '', dayOffset: 0, minutesAgo: 0, photo: album[0].photo, album, reactions: [] }, ...ps]);
    return true;
  }, [links]);

  const seen = useMemo(() => lockBacks(posts), [posts]);
  const postedToday = posts.some((p) => p.from === 'me' && p.dayOffset === 0 && !p.remote && !p.album);

  const value: Store = {
    friends, me, updateMe, posts: seen, links, annivs, chats, toast, wishes, addWish, postAlbum, pins, togglePin, skyBg, setSkyBg, friend, history, names, postedToday,
    show, addLinkPost, addRemotePost, remoteToday, remoteBlock, remoteLeft, groupRemoteBlock, groups, group, addGroup, renameGroup, addMembers, leaveGroup, react, cancelReaction, deletePost, addComment, addFriend, notifSeen, setNotifSeen, addAnniversary, send, poke, pokeWhy, pokes, pokeRest, setPokeRest, chatPush, setChatPush,
    birthTaught, setBirthTaught, shareId, setShareId,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('StoreProvider がありません');
  return s;
}

/** 今日が自分の誕生日か（「今日」が風船とろうそくになる日。友達の画面は変えない） */
export const isMyDay = (st: Store) => st.me.month > 0 && daysUntil(st.me.month, st.me.day) === 0;

/** 今日もう誕生日のアルバムを出したか */
export const albumDone = (st: Store) => st.posts.some((p) => p.album && p.from === 'me' && p.dayOffset === 0);

/** 自分が友達と撮った写真を、1回の撮影につき1枚ずつ（新しい順） */
export function allShots(st: Store): LinkRecord[] {
  const had = new Set<string>();
  return st.friends.flatMap((f) => photosWith(st, f.id)).sort((a, b) => a.dayOffset - b.dayOffset).filter((x) => { const k = shotKey(x); return !had.has(k) && !!had.add(k); });
}
export const shotKey = (x: LinkRecord) => x.postId ?? x.group ?? x.id;

/** その人といっしょに撮った写真（新しい順）。遠隔リンクの写真も入れる（リンク回数には数えない） */
export function photosWith(st: Store, id: string): LinkRecord[] {
  const far = st.posts.filter((p) => p.remote && p.from === 'me' && p.with.includes(id))
    .map((p): LinkRecord => ({ id: p.id, with: id, dayOffset: p.dayOffset, title: p.title, photo: p.photo, postId: p.id, remote: true }));
  return [...far, ...st.history(id)].filter((x) => x.photo).sort((a, b) => a.dayOffset - b.dayOffset);
}
