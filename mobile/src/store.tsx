import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { Anniversary, ChatMessage, Friend, LinkRecord, ME, Photo, Post, Shape, Wish, makeSeed, uid } from './data';

/** アプリ全体のデータ。今はダミーデータで、アプリを閉じると元に戻る（サーバーは次の段階） */
type Store = {
  friends: Friend[];
  /** 自分のプロフィール（編集できる） */
  me: Friend;
  updateMe: (p: Partial<Friend>) => void;
  posts: Post[];
  links: LinkRecord[];
  annivs: Anniversary[];
  chats: Record<string, ChatMessage[]>;
  toast: string | null;
  wishes: Record<string, Wish[]>;
  /** プロフィールのピン留め（'a:記念日id' か 'p:投稿id'、最大6個） */
  pins: string[];
  /** Skyの背景に使う自分の写真（null=いつもの夜空） */
  skyBg: string | null;
  setSkyBg: (uri: string | null) => void;
  togglePin: (key: string) => boolean;
  addWish: (to: string, stamp: string, text: string) => void;
  friend: (id: string) => Friend | undefined;
  history: (id: string) => LinkRecord[];
  names: (ids: string[]) => string;
  postedToday: boolean;
  show: (text: string) => void;
  addLinkPost: (ids: string[], title: string, photo: Photo) => Post;
  /** 遠隔リンク: 投稿だけ作る（links には入れない＝リンク回数・Skyに数えない） */
  addRemotePost: (id: string, title: string, photo: Photo) => Post;
  /** 今日この人ともう遠隔リンクしたか（同じ人とは1日1回まで） */
  remoteToday: (id: string) => boolean;
  /** 遠隔リンクできないときの理由（できるなら null） */
  remoteBlock: (id: string) => string | null;
  /** ストーリー用の1枚を作る画面で開いている投稿 */
  shareId: string | null;
  setShareId: (id: string | null) => void;
  react: (postId: string, shape: Shape) => Shape | undefined;
  cancelReaction: (postId: string) => void;
  addFriend: (f: Friend) => void;
  /** お知らせを開いたか（ベルの点を消す） */
  notifSeen: boolean;
  setNotifSeen: (v: boolean) => void;
  addComment: (postId: string, text: string) => void;
  addAnniversary: (a: Omit<Anniversary, 'id' | 'who'>) => void;
  send: (to: string, text: string) => void;
  /** ＋の上のマークで送る先（画面でいちばん大きく見えている投稿）と、送る形 */
  target: string | null;
  setTarget: (id: string | null) => void;
  aim: Shape;
  /** 投げ方の説明を見せ終わったか（最初の1回だけ出す） */
  aimTaught: boolean;
  setAimTaught: (v: boolean) => void;
  setAim: (s: Shape) => void;
  burst: { postId: string; shape: Shape; k: number } | null;
  /** 投稿の写真の場所（投げたマークの行き先を測る） */
  photoRefs: React.MutableRefObject<Record<string, Measurable | null>>;
  fire: (postId: string, shape: Shape) => void;
};

export type Measurable = { measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => void };

/** 会ってリンクした回数がこの数になると、その人と遠隔リンク（電話しながら撮る）ができるようになる */
export const REMOTE_UNLOCK = 3;

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const seed = useMemo(makeSeed, []);
  const [friends, setFriends] = useState(seed.friends);
  const addFriend = useCallback((f: Friend) => setFriends((fs) => (fs.some((x) => x.id === f.id) ? fs : [...fs, f])), []);
  const [notifSeen, setNotifSeen] = useState(false);
  const [posts, setPosts] = useState(seed.posts);
  const [links, setLinks] = useState(seed.links);
  const [annivs, setAnnivs] = useState(seed.annivs);
  const [chats, setChats] = useState(seed.chats);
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
  const [target, setTarget] = useState<string | null>(null);
  const [aim, setAim] = useState<Shape>('heart');
  const [aimTaught, setAimTaught] = useState(false);
  const [burst, setBurst] = useState<Store['burst']>(null);
  const fire = useCallback((postId: string, shape: Shape) => setBurst({ postId, shape, k: Date.now() }), []);
  const photoRefs = useRef<Record<string, Measurable | null>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [me, setMe] = useState<Friend>({ ...ME, bio: '写真と記念日が好き。会ったらリンクしよ' });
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

  const addLinkPost = useCallback((ids: string[], title: string, photo: Photo) => {
    const group = ids.length > 1 ? uid() : undefined;
    setLinks((ls) => [...ls, ...ids.map((id) => ({ id: uid(), with: id, dayOffset: 0, title, group, photo }))]);
    const post: Post = { id: uid(), from: 'me', with: ids, title, text: '', dayOffset: 0, minutesAgo: 0, photo, reactions: [] };
    setPosts((ps) => [post, ...ps]);
    // デモ: 少しすると友達から反応が届く（サーバーができたら本物に置き換え）
    const others = friends.filter((f) => !ids.includes(f.id)).sort(() => Math.random() - 0.5).slice(0, 3);
    others.forEach((f, i) => setTimeout(() => {
      setPosts((ps) => ps.map((p) => (p.id === post.id ? { ...p, reactions: [...p.reactions, { who: f.id, shape: Math.random() < 0.6 ? 'heart' : 'star' }] } : p)));
    }, 5000 + i * 4000));
    return post;
  }, [friends]);
  const addRemotePost = useCallback((id: string, title: string, photo: Photo) => {
    const post: Post = { id: uid(), from: 'me', with: [id], title, text: '', dayOffset: 0, minutesAgo: 0, photo, reactions: [], remote: true };
    setPosts((ps) => [post, ...ps]);
    return post;
  }, []);
  const remoteBlock = useCallback((id: string) => {
    const f = id === 'me' ? me : friends.find((x) => x.id === id);
    const left = REMOTE_UNLOCK - links.filter((l) => l.with === id).length;
    if (left > 0) return `${f?.name ?? ''}とは、あと${left}回会ってリンクすると遠隔リンクできます`;
    if (posts.some((p) => p.remote && p.dayOffset === 0 && (p.with.includes(id) || p.from === id))) return `${f?.name ?? ''}とは今日もう遠隔リンクしました（1日1回まで）`;
    return null;
  }, [links, posts, friends, me]);
  const remoteToday = useCallback((id: string) => posts.some((p) => p.remote && p.dayOffset === 0 && (p.with.includes(id) || p.from === id)), [posts]);
  const [shareId, setShareId] = useState<string | null>(null);

  /** 1人1個まで。投げ直すと前のは消える */
  const react = useCallback(
    (postId: string, shape: Shape) => {
      const prev = posts.find((p) => p.id === postId)?.reactions.find((r) => r.who === 'me')?.shape;
      setPosts((ps) => ps.map((p) => (p.id === postId
        ? { ...p, reactions: [...p.reactions.filter((r) => r.who !== 'me'), { who: 'me', shape }] }
        : p)));
      return prev;
    },
    [posts],
  );
  const cancelReaction = useCallback((postId: string) => {
    setPosts((ps) => ps.map((p) => (p.id === postId ? { ...p, reactions: p.reactions.filter((r) => r.who !== 'me') } : p)));
  }, []);

  const addComment = useCallback((postId: string, text: string) => {
    setPosts((ps) => ps.map((p) => (p.id === postId ? { ...p, comments: [...(p.comments || []), { id: uid(), who: 'me', text }] } : p)));
  }, []);

  const addAnniversary = useCallback((a: Omit<Anniversary, 'id' | 'who'>) => {
    setAnnivs((as) => [...as, { ...a, id: uid(), who: 'me' }]);
  }, []);
  const send = useCallback((to: string, text: string) => {
    setChats((c) => ({ ...c, [to]: [...(c[to] || []), { id: uid(), from: 'me', text }] }));
  }, []);

  const addWish = useCallback((to: string, stamp: string, text: string) => {
    setWishes((w) => ({ ...w, [to]: [{ id: uid(), from: 'me', stamp, text }, ...(w[to] || [])] }));
  }, []);

  const postedToday = posts.some((p) => p.from === 'me' && p.dayOffset === 0 && !p.remote);

  const value: Store = {
    friends, me, updateMe, posts, links, annivs, chats, toast, wishes, addWish, pins, togglePin, skyBg, setSkyBg, friend, history, names, postedToday,
    show, addLinkPost, addRemotePost, remoteToday, remoteBlock, react, cancelReaction, addComment, addFriend, notifSeen, setNotifSeen, addAnniversary, send,
    target, setTarget, aim, setAim, aimTaught, setAimTaught, burst, fire, photoRefs, shareId, setShareId,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('StoreProvider がありません');
  return s;
}
