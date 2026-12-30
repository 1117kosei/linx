import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { Session } from '@supabase/supabase-js';
import { Ctx, PokeWhy, REMOTE_UNLOCK, Store } from '../store';
import type { Anniversary, ChatMessage, Friend, Group, LinkRecord, Photo, Post, Shape, Wish } from '../data';
import { GROUP_MAX, uid } from '../data';
import { AuthScreen, ProfileSetup, WaitScreen } from '../screens/AuthScreens';
import { call, sb } from './supabase';
import { hear } from './rtc';
import { forgetNear, NEAR, resumeNear } from './near';
import { forgetPush, resumePush } from './push';
import { emptyTrash, loadUrls, removeAll, upload, urlOf } from './photos';

// ---------- サーバーから届く形（supabase/migrations の linx_state） ----------
export type Person = { id: string; name: string; handle: string; color: string; photo: string | null };
type Full = Person & { month: number; day: number; bio: string };
type State = {
  me: Full & { invite: string; pins: string[] };
  friends: (Full & { since: string; pins: { id: string; title: string; at: string; photos: string[] | null }[] })[];
  people: Person[];
  requests: (Person & { at: string })[];
  posts: { id: string; at: string; album?: { id: string; photo: string | null }[][]; people: { id: string; photo: string | null; back: string | null; locked?: boolean; title: string; gone: boolean }[];
    reactions: { who: string | null; shape: Shape; at: string; x?: number | null; y?: number | null; month?: number; day?: number }[]; comments: { id: string; who: string; text: string; at: string }[] }[];
  messages: { id: string; from: string; to: string; text: string; at: string }[];
  wishes: { id: string; from: string; to: string; stamp: string; text: string; at: string; posts?: string[] }[];
  annivs: (Omit<Anniversary, 'who'> & { who: string })[];
};
/** 遠隔リンクのこと（supabase/migrations の remote_state） */
type Far = {
  /** 友達ごとの、遠隔リンクできない理由（null=できる） */
  block: Record<string, 'meet' | 'today' | null>;
  calls: { id: string; from: string; here: boolean }[];
  missed: { id: string; from: string; at: string }[];
  /** 遠隔で撮った投稿の id */
  posts: string[];
};
/** グループ（supabase/migrations の group_state）。people=友達でないメンバーと、抜けた人 */
type Groups = {
  /** today=今日はもう遠隔リンクで撮った、open=今だれかが待っていて自分も入れる */
  groups: { id: string; name: string; members: string[]; today: boolean; open: boolean }[];
  people: Person[];
  /** from が空なら、だれかが入った・抜けたなどのお知らせ */
  messages: { id: string; group: string; from: string | null; text: string; at: string }[];
  calls: { id: string; group: string; from: string; here: boolean }[];
  missed: { id: string; group: string; from: string; at: string }[];
};
const NO_GROUPS: Groups = { groups: [], people: [], messages: [], calls: [], missed: [] };
/** 近くにいる友達のお知らせ（supabase/migrations の near_state）。アプリ版だけ */
type Near = { picks: string[]; hits: { from: string; at: string }[] };
/** つつく（supabase/migrations の poke_state）。block=友達ごとの、つつけない理由（null=つつける） */
type Pokes = { block: Record<string, PokeWhy | null>; rest: boolean; /** メッセージの通知がオンか */ chat: boolean; got: { from: string; at: string; today: boolean }[] };
const NO_POKES: Pokes = { block: {}, rest: false, chat: true, got: [] };
const NO_NEAR: Near = { picks: [], hits: [] };
export type Found = Person & { status: 'me' | 'friend' | 'sent' | 'received' | 'none' };

export type ReportKind = 'post' | 'comment' | 'person' | 'contact';
const REPORTED = 'linx.reported';
const BAD_WORDS = 'その言葉は使えません。言いかえてみてね';
/** 本物のサーバーにつながっているときだけある機能 */
export type LiveApi = {
  myId: string;
  invite: string;
  requests: (Friend & { at: number })[];
  answer: (id: string, ok: boolean) => Promise<void>;
  find: (handle: string) => Promise<Found | null>;
  findInvite: (token: string) => Promise<Found | null>;
  request: (id: string) => Promise<'friend' | 'sent'>;
  unfriend: (id: string) => Promise<void>;
  block: (id: string) => Promise<void>;
  refresh: () => Promise<void>;
  /** リンク中の集まりに変化があったときに呼ばれる */
  onLink: (f: () => void) => () => void;
  /** 今かかってきている遠隔リンク。here=相手が画面を開いて待っている。group=グループからのとき */
  calls: { id: string; from: Friend; here: boolean; group?: Group }[];
  /** 出られなかった遠隔リンク（3日前まで） */
  missed: { id: string; from: Friend; at: number; group?: Group }[];
  refreshCalls: () => Promise<void>;
  decline: (call: string, group?: boolean) => Promise<void>;
  /** このグループで今だれかが待っていて、呼ぶ人をえらばずに入れる */
  groupOpen: (id: string) => boolean;
  /** picks=お知らせをオンにした友達、hits=近くにいたかもしれない友達（1日前まで） */
  near: { picks: string[]; hits: { from: Friend; at: number }[]; pick: (id: string, on: boolean) => Promise<void> };
  signOut: () => void;
  /** 通報（ref=投稿・コメント・人の id）とお問い合わせ。通報した投稿とコメントは、このスマホには出さなくする */
  report: (kind: ReportKind, ref: string | null, reason: string, note?: string) => Promise<boolean>;
  /** アカウントを、写真もふくめて全部消す */
  deleteAccount: () => Promise<boolean>;
};

export const toFriend = (p: Person & Partial<Full>): Friend => ({
  id: p.id, name: p.name, handle: p.handle, color: p.color, photo: urlOf(p.photo),
  // 友達でない人の誕生日は届かない（0 = わからない）
  month: p.month ?? 0, day: p.day ?? 0, bio: p.bio ?? '', close: true,
});
const midnight = (t: number) => new Date(t).setHours(0, 0, 0, 0);
const dayOffset = (at: string) => Math.max(0, Math.round((midnight(Date.now()) - midnight(Date.parse(at))) / 864e5));
const LOCKED = Symbol('locked');
const toPhoto = (paths: (string | typeof LOCKED | null)[]): Photo => {
  const parts = paths.filter((p) => p !== null && p !== '').map((p): Photo => (p === LOCKED ? { kind: 'locked' } : { kind: 'uri', uri: urlOf(p as string) ?? '' }));
  return parts.length === 1 ? parts[0] : { kind: 'composite', parts };
};
const FAIL = 'うまく送れませんでした。電波のいいところでもう一度ためしてね';
export const remoteWhy = (why: 'meet' | 'today' | null, name: string) => (why === 'meet' ? `${name}とは、会って${REMOTE_UNLOCK}回リンクすると遠隔リンクできます`
  : why === 'today' ? `${name}とは今日もう遠隔リンクしました（1日1回まで）` : null);
const notYet = (): never => { throw new Error('この機能は、まだサーバーにつながっていません'); };

export function LiveProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = sb.auth.onAuthStateChange((e, s) => {
      // 別の場所でログインが切れたときも、位置を調べるのをやめる
      if (e === 'SIGNED_OUT') forgetNear().catch(() => {});
      setSession(s);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  if (session === undefined) return <WaitScreen />;
  if (!session) return <AuthScreen />;
  return <Signed key={session.user.id} myId={session.user.id} name={session.user.user_metadata?.name}>{children}</Signed>;
}

function Signed({ myId, name, children }: { myId: string; name?: string; children: React.ReactNode }) {
  // undefined=まだ届いていない、null=プロフィールをまだ作っていない
  const [state, setState] = useState<State | null | undefined>(undefined);
  const [far, setFar] = useState<Far | null>(null);
  const [near, setNear] = useState<Near>(NO_NEAR);
  const [pokes, setPokes] = useState<Pokes>(NO_POKES);
  const [rooms, setRooms] = useState<Groups>(NO_GROUPS);
  const [failed, setFailed] = useState(false);
  const linkSubs = useRef(new Set<() => void>()).current;

  // 取り直しは1つずつ。取っている間に変わったら、終わったあとにもう1回だけ取る
  const job = useRef<Promise<void> | null>(null);
  const next = useRef<Promise<void> | null>(null);
  const load = useCallback(async () => {
    try {
      const [s, r, n, k, g] = await Promise.all([call<State | null>('linx_state'), call<Far>('remote_state'), NEAR ? call<Near>('near_state').catch(() => null) : null, call<Pokes>('poke_state').catch(() => null), call<Groups>('group_state').catch(() => null)]);
      if (s) {
        await loadUrls([s.me.photo, ...s.friends.flatMap((f) => [f.photo, ...f.pins.flatMap((p) => p.photos ?? [])]), ...s.people.map((p) => p.photo),
          ...s.requests.map((p) => p.photo), ...(g?.people ?? []).map((p) => p.photo), ...s.posts.flatMap((p) => [...p.people.flatMap((x) => [x.photo, x.back]), ...(p.album ?? []).flat().map((x) => x.photo)])]);
      }
      setFar(r);
      if (n) setNear(n);
      if (k) setPokes(k);
      if (g) setRooms(g);
      setState(s);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  const refresh = useCallback((): Promise<void> => {
    if (!job.current) {
      job.current = load().finally(() => { job.current = null; });
      return job.current;
    }
    next.current ??= job.current.then(() => { next.current = null; return refresh(); });
    return next.current;
  }, [load]);

  useEffect(() => {
    refresh();
    emptyTrash().catch(() => {});
    resumeNear().catch(() => {});
    resumePush().catch(() => {});
    let ch: ReturnType<typeof sb.channel> | null = null;
    let off = false;
    sb.realtime.setAuth().then(() => {
      if (off) return;
      ch = sb.channel(`u:${myId}`, { config: { private: true } })
        .on('broadcast', { event: 'changed' }, (m) => { if (m.payload?.kind === 'link') linkSubs.forEach((f) => f()); else refresh(); })
        .on('broadcast', { event: 'rtc' }, (m) => hear(m.payload as Parameters<typeof hear>[0]))
        .subscribe((s) => { if (s === 'SUBSCRIBED') refresh(); });
    });
    // 知らせが届かなかったときの保険と、日付が変わったときのため
    const t = setInterval(() => { if (AppState.currentState === 'active') refresh(); }, 60e3);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') { refresh(); resumePush().catch(() => {}); linkSubs.forEach((f) => f()); } });
    return () => { off = true; clearInterval(t); sub.remove(); if (ch) sb.removeChannel(ch); };
  }, [myId, refresh, linkSubs]);

  const refreshCalls = useCallback(async () => { try { const [r, g] = await Promise.all([call<Far>('remote_state'), call<Groups>('group_state')]); setFar(r); setRooms(g); } catch { /* 次に取り直す */ } }, []);

  if (state === undefined || (state && !far)) return <WaitScreen failed={failed} onRetry={refresh} />;
  if (state === null) return <ProfileSetup onDone={refresh} name={name} />;
  return <Ready myId={myId} state={state} setState={setState as Ready['setState']} refresh={refresh} far={far!} near={near} setNear={setNear} pokes={pokes} setPokes={setPokes} rooms={rooms} setRooms={setRooms} refreshCalls={refreshCalls} linkSubs={linkSubs}>{children}</Ready>;
}

type Ready = { myId: string; state: State; setState: React.Dispatch<React.SetStateAction<State>>; refresh: () => Promise<void>; far: Far; near: Near; setNear: React.Dispatch<React.SetStateAction<Near>>; pokes: Pokes; setPokes: React.Dispatch<React.SetStateAction<Pokes>>; rooms: Groups; setRooms: React.Dispatch<React.SetStateAction<Groups>>; refreshCalls: () => Promise<void>; linkSubs: Set<() => void>; children: React.ReactNode };

function Ready({ myId, state, setState, refresh, far, near, setNear, pokes, setPokes, rooms, setRooms, refreshCalls, linkSubs, children }: Ready) {
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((text: string) => {
    setToast(text);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 2200);
  }, []);
  const [birthTaught, setTaught] = useState(() => localStorage.getItem('linx.birthTaught') === '1');
  const [seenAt, setSeenAt] = useState(() => Number(localStorage.getItem('linx.seenAt')) || 0);
  const [reported, setReported] = useState<string[]>(() => JSON.parse(localStorage.getItem(REPORTED) ?? '[]'));
  const [shareId, setShareId] = useState<string | null>(null);
  const [skyBg, setSkyBg] = useState<string | null>(null);

  const data = useMemo(() => {
    const id = (x: string) => (x === myId ? 'me' : x);
    const friends = state.friends.map((f): Friend => ({
      ...toFriend(f), since: Date.parse(f.since),
      pins: f.pins.map((p) => ({ id: p.id, title: p.title, dayOffset: dayOffset(p.at), photo: toPhoto(p.photos ?? []) })),
    }));
    const isFriend = new Set(friends.map((f) => f.id));
    const remote = new Set(far.posts);
    // 中の写真が全部見られなくなったアルバムは、出さない
    const posts = state.posts.filter((p) => !reported.includes(p.id) && (p.album?.length || p.people.some((x) => x.photo))).map((p): Post => {
      const mine = p.people.some((x) => x.id === myId);
      // 自分が写っていれば自分を、そうでなければ友達（タイトルを付けた人が優先）を先頭にして、その人のタイトルを出す。
      // 自分の投稿を消した人（gone）は、写真には残るが先頭にはしない
      const lead = p.people.filter((x) => (mine ? x.id === myId : isFriend.has(x.id) && !x.gone));
      const first = lead.find((x) => x.title) ?? lead[0] ?? p.people[0];
      const people = [first, ...p.people.filter((x) => x !== first)];
      const album = (p.album ?? []).map((a) => ({ photo: toPhoto(a.map((x) => x.photo)), with: a.map((x) => id(x.id)).filter((x) => x !== id(first.id)) }));
      return {
        id: p.id, album: album.length ? album : undefined, remote: remote.has(p.id), title: first.title, text: '', from: id(first.id), with: people.slice(1).map((x) => id(x.id)),
        dayOffset: dayOffset(p.at), minutesAgo: Math.floor((Date.now() - Date.parse(p.at)) / 6e4), photo: album[0]?.photo ?? toPhoto(people.map((x) => x.photo)), cast: people.filter((x) => x.photo).map((x) => id(x.id)),
        // 裏がない人は、裏でも表の写真を出す（並びがずれないように）。locked=まだ内カメでいっしょに撮っていない人
        back: people.some((x) => x.photo && (x.back || x.locked)) ? toPhoto(people.map((x) => x.photo && (x.locked ? LOCKED : x.back ?? x.photo))) : undefined,
        reactions: p.reactions.map((r) => ({ who: id(r.who ?? ''), shape: r.shape, x: r.x ?? undefined, y: r.y ?? undefined, month: r.month, day: r.day, at: Date.parse(r.at) })),
        comments: p.comments.filter((c) => !reported.includes(c.id)).map((c) => ({ id: c.id, who: id(c.who), text: c.text, at: Date.parse(c.at) })),
      };
    });
    // 遠隔で撮ったものは、リンク回数に数えない
    const links = posts.filter((p) => p.from === 'me' && !p.remote).flatMap((p) => p.with.map((w, i): LinkRecord => ({
      id: i ? `${p.id}:${w}` : p.id, with: w, dayOffset: p.dayOffset, title: p.title, group: p.with.length > 1 ? p.id : undefined, photo: p.photo, postId: p.id,
    })));
    // 最近話した人が上に来るように、新しいほうから並べる
    const chats: Record<string, ChatMessage[]> = {};
    [...state.messages].reverse().forEach((m) => {
      (chats[m.from === myId ? m.to : m.from] ??= []).unshift({ id: m.id, from: id(m.from), text: m.text });
    });
    rooms.messages.forEach((m) => { (chats[m.group] ??= []).push({ id: m.id, from: m.from ? id(m.from) : 'system', text: m.text }); });
    const wishes: Record<string, Wish[]> = {};
    // 添えた写真は、本人と書いた人にだけ届く。どちらも写っている投稿なので、posts の中にある
    state.wishes.forEach((w) => {
      const to = id(w.to), other = to === 'me' ? id(w.from) : to;
      const shots = (w.posts ?? []).flatMap((x): LinkRecord[] => { const p = posts.find((q) => q.id === x); return p ? [{ id: p.id, postId: p.id, with: other, dayOffset: p.dayOffset, title: p.title, photo: p.photo }] : []; });
      (wishes[to] ??= []).push({ id: w.id, from: id(w.from), stamp: w.stamp, text: w.text, at: Date.parse(w.at), shots });
    });
    const requests = state.requests.map((r) => ({ ...toFriend(r), at: Date.parse(r.at) }));
    const newest = Math.max(0, ...requests.map((r) => r.at), ...friends.map((f) => f.since ?? 0), ...(wishes.me ?? []).map((w) => w.at ?? 0), ...[...far.missed, ...rooms.missed].map((c) => Date.parse(c.at)), ...near.hits.map((h) => Date.parse(h.at)), ...pokes.got.map((k) => Date.parse(k.at)),
      ...posts.filter((p) => p.from === 'me').flatMap((p) => [...p.reactions, ...(p.comments ?? [])].filter((x) => x.who !== 'me').map((x) => x.at ?? 0)));
    return {
      me: { ...toFriend(state.me), id: 'me' }, friends, people: [...state.people, ...rooms.people].map(toFriend), posts, links, chats, wishes, requests, newest,
      annivs: state.annivs.map((a) => ({ ...a, who: id(a.who) })), pins: state.me.pins.map((p) => `l:${p}`),
    };
  }, [state, far, near, pokes, rooms, myId, reported]);

  /** 画面を先に変えてから送る。失敗したら取り直して元に戻す */
  const send = useCallback(async (fn: string, args: Record<string, unknown>, ahead?: (s: State) => State) => {
    if (ahead) setState(ahead);
    try {
      await call(fn, args);
    } catch (e) {
      show((e as Error).message === 'bad_words' ? BAD_WORDS : FAIL);
    }
    await refresh();
  }, [setState, refresh, show]);

  const friend = useCallback((id: string) => (id === 'me' ? data.me : data.friends.find((f) => f.id === id) ?? data.people.find((f) => f.id === id)), [data]);
  const names = useCallback((ids: string[]) => {
    const fs = ids.map(friend).filter((f): f is Friend => !!f);
    if (fs.length <= 3) return fs.map((f) => f.name).join('・');
    return `${fs.slice(0, 2).map((f) => f.name).join('・')}ほか${fs.length - 2}人`;
  }, [friend]);
  // 名前を付けていないグループは、自分のほかのメンバーの名前をならべる
  const groups = useMemo(() => rooms.groups.map((g): Group => ({ id: g.id, name: g.name || names(g.members) || 'グループ', members: g.members })), [rooms, names]);
  const group = useCallback((id: string) => groups.find((g) => g.id === id), [groups]);
  /** グループを変える。画面は、終わって取り直してから変わる */
  const change = async <T,>(fn: string, args: Record<string, unknown>): Promise<T | null> => {
    let made: T | null = null;
    try {
      made = await call<T>(fn, args);
    } catch (e) {
      const m = (e as Error).message;
      show(m === 'bad_words' ? BAD_WORDS : m === 'group_full' ? `グループは自分も入れて${GROUP_MAX}人まで` : m === 'group_blocked' ? 'いっしょのグループに入れない人がいます' : m === 'not_friends' ? '入れられるのは友達だけです' : FAIL);
    }
    await refresh();
    return made;
  };
  const now = () => new Date().toISOString();

  const live: LiveApi = {
    myId, invite: state.me.invite, requests: data.requests, refresh,
    answer: async (id, ok) => {
      setState((s) => ({ ...s, requests: s.requests.filter((r) => r.id !== id) }));
      await send('answer_request', { p_from: id, p_ok: ok });
    },
    find: (h) => call<Found | null>('find_person', { p_handle: h }),
    findInvite: (t) => call<Found | null>('find_invite', { p_invite: t }),
    request: async (id) => { const r = await call<'friend' | 'sent'>('request_friend', { p_id: id }); await refresh(); return r; },
    unfriend: (id) => send('unfriend', { p_id: id }),
    block: (id) => send('block_person', { p_id: id }),
    calls: [...far.calls.map((c) => ({ ...c, group: undefined })), ...rooms.calls].flatMap((c) => {
      const from = friend(c.from), g = c.group ? group(c.group) : undefined;
      return from && !c.group === !g ? [{ ...c, from, group: g }] : [];
    }),
    missed: [...far.missed.map((c) => ({ ...c, group: undefined })), ...rooms.missed].flatMap((c) => {
      const from = friend(c.from), g = c.group ? group(c.group) : undefined;
      return from && !c.group === !g ? [{ id: c.id, from, at: Date.parse(c.at), group: g }] : [];
    }),
    groupOpen: (id) => !!rooms.groups.find((g) => g.id === id)?.open,
    refreshCalls,
    decline: async (id, inGroup) => { await call(inGroup ? 'group_answer' : 'remote_answer', { p_call: id, p_ok: false }).catch(() => {}); await refreshCalls(); },
    onLink: (f) => { linkSubs.add(f); return () => { linkSubs.delete(f); }; },
    near: {
      picks: near.picks,
      hits: near.hits.flatMap((h) => { const from = friend(h.from); return from ? [{ from, at: Date.parse(h.at) }] : []; }),
      pick: async (id, on) => {
        setNear((n) => ({ ...n, picks: on ? [...n.picks, id] : n.picks.filter((x) => x !== id) }));
        await send('near_pick', { p_id: id, p_on: on });
        if (on) resumeNear().catch(() => {});
      },
    },
    signOut: async () => { await forgetNear().catch(() => {}); await forgetPush().catch(() => {}); sb.auth.signOut({ scope: 'local' }); },
    report: async (kind, ref, reason, note = '') => {
      try {
        await call('report', { p_kind: kind, p_ref: ref, p_reason: reason, p_note: note });
      } catch (e) {
        show((e as Error).message === 'too_many' ? '今日はもう送れません。明日またためしてね' : FAIL);
        return false;
      }
      if (ref && kind !== 'person') setReported((r) => { const next = [...r, ref].slice(-300); localStorage.setItem(REPORTED, JSON.stringify(next)); return next; });
      return true;
    },
    deleteAccount: async () => {
      try {
        await forgetNear().catch(() => {});
        await forgetPush().catch(() => {});
        await removeAll(await call<string[]>('close_account'));
        await call('delete_account');
      } catch {
        await refresh();
        return false;
      }
      Object.keys(localStorage).filter((k) => /^linx[.-]/.test(k)).forEach((k) => localStorage.removeItem(k));
      await sb.auth.signOut({ scope: 'local' });
      return true;
    },
  };

  // 友達でない人（グループのメンバーなど）も、まず会ってリンクしてから
  const remoteLeft = (id: string) => (id in far.block && far.block[id] !== 'meet' ? 0 : REMOTE_UNLOCK);
  const value: Store = {
    ...data, live, friend, names, show, toast, birthTaught, shareId, setShareId, skyBg, setSkyBg,
    setBirthTaught: (v) => { localStorage.setItem('linx.birthTaught', v ? '1' : ''); setTaught(v); },
    history: (id) => data.links.filter((l) => l.with === id).sort((a, b) => a.dayOffset - b.dayOffset),
    postedToday: data.posts.some((p) => p.from === 'me' && p.dayOffset === 0 && !p.album),
    updateMe: async (p) => {
      const m = { ...data.me, ...p };
      let photo = m.photo === data.me.photo ? state.me.photo : null;
      if (m.photo && m.photo !== data.me.photo) photo = await upload(`avatar/${myId}`, m.photo, 1080);
      await call('update_profile', { p_name: m.name, p_handle: m.handle, p_bio: m.bio ?? '', p_month: m.month, p_day: m.day, p_photo: photo });
      await refresh();
    },
    togglePin: (key) => {
      const id = key.slice(2), on = state.me.pins.includes(id);
      if (!on && state.me.pins.length >= 6) return false;
      const pins = on ? state.me.pins.filter((x) => x !== id) : [...state.me.pins, id];
      send('set_pins', { p_pins: pins }, (s) => ({ ...s, me: { ...s.me, pins } }));
      return true;
    },
    react: (postId, at) => {
      send('react', { p_post: postId, p_shape: 'birth', p_x: at.x, p_y: at.y }, (s) => ({ ...s, posts: s.posts.map((p) => (p.id === postId
        ? { ...p, reactions: [...p.reactions.filter((r) => r.who !== myId), { who: myId, shape: 'birth', ...at, at: p.reactions.find((r) => r.who === myId)?.at ?? now() }] } : p)) }));
    },
    cancelReaction: (postId) => {
      send('react', { p_post: postId, p_shape: null }, (s) => ({ ...s, posts: s.posts.map((p) => (p.id === postId ? { ...p, reactions: p.reactions.filter((r) => r.who !== myId) } : p)) }));
    },
    addComment: (postId, text) => {
      send('add_comment', { p_post: postId, p_text: text }, (s) => ({ ...s, posts: s.posts.map((p) => (p.id === postId
        ? { ...p, comments: [...p.comments, { id: uid(), who: myId, text, at: now() }] } : p)) }));
    },
    deletePost: async (postId) => {
      try {
        await call('delete_post', { p_post: postId });
      } catch (e) {
        // もう消えていたら（別のスマホで消したなど）、それでよい
        if ((e as Error).message !== 'not_found') { show('削除できませんでした。電波のいいところでもう一度ためしてね'); return false; }
      }
      emptyTrash(true).catch(() => {});
      await refresh();
      return true;
    },
    send: (to, text) => {
      if (group(to)) {
        setRooms((r) => ({ ...r, messages: [...r.messages, { id: uid(), group: to, from: myId, text, at: now() }] }));
        send('send_group_message', { p_group: to, p_text: text });
        return;
      }
      send('send_message', { p_to: to, p_text: text }, (s) => ({ ...s, messages: [...s.messages, { id: uid(), from: myId, to, text, at: now() }] }));
    },
    pokes: pokes.got.map((k) => ({ ...k, at: Date.parse(k.at) })), pokeRest: pokes.rest, pokeWhy: (id) => pokes.block[id],
    poke: async (id) => {
      const name = friend(id)?.name ?? '';
      setPokes((k) => ({ ...k, block: { ...k.block, [id]: 'done' } }));
      try {
        await call('poke', { p_to: id });
        show(`${name}をつつきました`);
      } catch (e) {
        // 押すまでの間に相手が撮った・夜になったなど。取り直すとボタンに理由が出る
        show((e as Error).message.startsWith('poke_') ? `${name}は今つつけません` : FAIL);
      }
      await refresh();
    },
    setPokeRest: (on) => { setPokes((k) => ({ ...k, rest: on })); send('poke_rest', { p_on: on }); },
    chatPush: pokes.chat, setChatPush: (on) => { setPokes((k) => ({ ...k, chat: on })); send('chat_push', { p_on: on }); },
    addWish: (to, stamp, text, shots) => {
      const posts = shots.flatMap((x) => x.postId ?? []);
      send('add_wish', { p_to: to, p_stamp: stamp, p_text: text, ...(posts.length && { p_posts: posts }) }, (s) => ({ ...s, wishes: [{ id: uid(), from: myId, to, stamp, text, at: now(), posts }, ...s.wishes.filter((w) => w.from !== myId || w.to !== to)] }));
    },
    postAlbum: async (shots) => {
      try {
        await call('post_album', { p_posts: shots.flatMap((x) => x.postId ?? []) });
      } catch (e) {
        const why = (e as Error).message;
        show(why === 'done' ? '今日はもう出しました' : why === 'not_birthday' ? '誕生日の日だけ出せます' : FAIL);
        await refresh();
        return false;
      }
      await refresh();
      return true;
    },
    addAnniversary: (a) => { send('add_anniv', { p_title: a.title, p_month: a.month, p_day: a.day, p_emoji: a.emoji }, (s) => ({ ...s, annivs: [...s.annivs, { ...a, id: uid(), who: myId }] })); },
    notifSeen: data.newest <= seenAt,
    setNotifSeen: () => { localStorage.setItem('linx.seenAt', String(Date.now())); setSeenAt(Math.max(Date.now(), data.newest)); },
    groups, group,
    addGroup: async (name, members) => { const id = await change<string>('create_group', { p_name: name, p_ids: members }); return id ? { id, name, members } : null; },
    renameGroup: (id, name) => { change('rename_group', { p_group: id, p_name: name }); },
    addMembers: (id, members) => { change('add_group_members', { p_group: id, p_ids: members }); },
    leaveGroup: (id) => {
      setRooms((r) => ({ ...r, groups: r.groups.filter((g) => g.id !== id), messages: r.messages.filter((m) => m.group !== id) }));
      change('leave_group', { p_group: id });
    },
    remoteToday: (id) => far.block[id] === 'today', remoteLeft,
    remoteBlock: (id) => (id in far.block ? remoteWhy(far.block[id], friend(id)?.name ?? '') : 'まだ友達ではありません'),
    groupRemoteBlock: (id) => {
      const g = rooms.groups.find((x) => x.id === id);
      if (!g) return 'グループが見つかりません';
      if (g.today) return 'このグループでは今日もう遠隔リンクしました（1日1回まで）';
      return g.open || g.members.filter((x) => !remoteLeft(x)).length >= 2 ? null : `会って${REMOTE_UNLOCK}回リンクした人が2人いると、グループで遠隔リンクできます`;
    },
    addLinkPost: notYet, addRemotePost: notYet, addFriend: notYet,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
