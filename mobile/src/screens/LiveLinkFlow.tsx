import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useStore } from '../store';
import { C } from '../theme';
import { fx, linkSound } from '../fx';
import { Friend, Photo, shortDate } from '../data';
import { TurnPhoto } from '../components/TurnPhoto';
import { Avatar, SHOT, Sub, Together } from '../components/ui';
import { QR, ScanQR } from '../components/QR';
import { FilmSwitch } from '../components/FilmSwitch';
import { FirstLens } from '../components/FirstLens';
import { Button } from '../components/nativecn/Button';
import { Card } from '../components/nativecn/Card';
import { Input } from '../components/nativecn/Input';
import { Text as UIText } from '../components/nativecn/Text';
import { call } from '../live/supabase';
import { inviteUrl } from '../live/invite';
import { loadUrls, stopped, uploadShot, urlOf } from '../live/photos';
import { canVideo } from '../live/webrtc';
import { useFarCall } from '../live/useFarCall';
import { askMotion, useShake } from '../live/useShake';
import { Person, remoteWhy, toFriend } from '../live/LiveProvider';
import { FarCalling } from './LiveCall';
import { FarStage, MicIcon } from './FarStage';
import { DashedLink, FarTag, GroupRings, PickCallees } from './RemoteLink';
import { BigRings, LinkChain, Pulse, s } from './LinkFlow';

type LinkState = {
  now: string; id: string; code: string; take: number; shootAt: string | null; postId: string | null; innerFirst?: boolean; innerFront?: boolean; again?: boolean; film?: boolean;
  people: (Person & { ready: boolean; shot: string | null; back: string | null })[];
  /** 遠隔リンクのときだけ（remote_beat）。here=相手が（グループでは全員が）画面を開いている。グループでは、away=閉じている人、ringing=まだ出ていない人 */
  call?: { status: 'calling' | 'answered' | 'declined'; here: boolean; away?: string[]; ringing?: string[] };
};
/** 前の集まりから抜けている途中。すぐ開き直したときに、あとから届いた「抜ける」で新しい集まりが消えないように待つ */
let leaving: Promise<unknown> = Promise.resolve();
const OFFLINE = 'サーバーにつながりませんでした。もう一度ためしてください';

/**
 * 本物のリンク: 全員のスマホが同じ「集まり」（サーバーの link_sessions）を見て動く。
 * 振る・QR・番号でつながる → 全員が「○人で撮る」 → 誰か1人が押すと全員が同じ時刻にシャッター → 投稿（友達になる）
 * far があれば遠隔リンク（顔と声がつながる。つなぐ部品がない Expo Go では写真だけ）: 友達を呼ぶ、またはかかってきた call に出る → 2人のカメラがついたら、そのあとは同じ
 * far.group ならグループの遠隔リンク（far.id はグループの id）: 呼ぶ人をえらぶ → 出た人から入る → いる人で同時に撮る
 */
export default function LiveLinkFlow({ onClose, code, far }: { onClose: () => void; code?: string; far?: { id: string; call?: string; group?: boolean } }) {
  const st = useStore();
  const live = st.live!;
  const insets = useSafeAreaInsets();
  const [ls, setLs] = useState<LinkState | null>(null);
  const [adding, setAdding] = useState(false); // 「＋ほかの人も」で相手探しに戻っている
  const [scan, setScan] = useState(false);
  const [typed, setTyped] = useState('');
  const [msg, setMsg] = useState('');
  const [title, setTitle] = useState('');
  const [done, setDone] = useState(false); // 自分のタイトルを決めて「投稿」を押した
  const [busy, setBusy] = useState(false);
  const [farCall, setFarCall] = useState<LinkState['call']>();
  const room = far?.group ? st.group(far.id) : undefined;
  const pair = !!far && !far.group; // 2人だけの遠隔リンク
  const farName = (far && (far.group ? room?.name : st.friend(far.id)?.name)) || '';
  const mates = (room?.members ?? []).map(st.friend).filter((f): f is Friend => !!f);
  // グループで呼ぶ人をえらぶ画面。出るときと、もうだれかが待っているときは、えらばずに入る
  const [picking, setPicking] = useState(() => !!far?.group && !far.call && !live.groupOpen(far.id));
  const [callees, setCallees] = useState(() => mates.filter((f) => !st.remoteLeft(f.id)));
  const shown = useRef(new Set<string>(['me'])).current;

  // ---------- サーバーとのやりとり ----------
  const offset = useRef({ ms: 0, rtt: Infinity }); // サーバーの時計とのずれ（いちばん速く返ってきたときの値を使う）
  const order = useRef({ sent: 0, got: 0 });
  const active = useRef(false);
  const isFar = !!far;
  const run = useCallback(async (fn: string, args?: Record<string, unknown>) => {
    const n = ++order.current.sent, t0 = Date.now();
    const r = await call<LinkState | null>(fn, args);
    const t1 = Date.now();
    if (r && t1 - t0 < offset.current.rtt) offset.current = { ms: Date.parse(r.now) - (t0 + t1) / 2, rtt: t1 - t0 };
    if (r) await loadUrls([...r.people.map((p) => p.photo), ...r.people.flatMap((p) => [p.shot, p.back])]);
    if (n > order.current.got && active.current) { order.current.got = n; setLs(r); if (r?.call) setFarCall(r.call); }
    return r;
  }, []);
  const poll = useCallback(() => { if (active.current) run(isFar ? 'remote_beat' : 'link_state').catch(() => {}); }, [run, isFar]);
  const on = !!ls;
  useEffect(() => {
    if (!on) return;
    const t = setInterval(poll, 2000);
    const off = live.onLink(poll);
    return () => { clearInterval(t); off(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, poll]);
  useEffect(() => () => { if (active.current) { active.current = false; leaving = call('link_leave').catch(() => {}); } }, []);
  // だれかに外されたら、最初に戻る
  const was = useRef(false);
  useEffect(() => {
    if (was.current && !ls) { active.current = false; setMsg(isFar ? 'つながりが切れました' : 'つながりが外れました。もう一度はじめてください'); }
    was.current = !!ls;
  }, [ls, isFar]);

  const act = async (fn: string, args?: Record<string, unknown>) => {
    if (busy) return false;
    setBusy(true);
    setMsg('');
    let ok = false;
    try {
      await run(fn, args);
      ok = true;
    } catch (e) {
      const m = (e as Error).message;
      setMsg(m === 'bad_words' ? 'その言葉は使えません。言いかえてみてね' : m === 'bad_code' ? 'その番号の集まりは見つかりませんでした' : m === 'not_ready' ? '全員の準備ができるまで待ってね' : m === 'one_shot' ? '4人以上は撮り直しなしの一発勝負です'
        : m === 'call_ended' ? 'この呼び出しは、もう終わっています' : m === 'not_friends' ? '友達とだけ遠隔リンクできます'
        : m === 'remote_group_today' ? 'このグループでは今日もう遠隔リンクしました（1日1回まで）' : m === 'group_busy' ? 'いま、ほかのメンバーが遠隔リンクしています' : m === 'remote_few' ? '呼べる人が2人以上いるときに、もう一度ためしてね'
        : m === 'remote_meet' || m === 'remote_today' ? remoteWhy(m === 'remote_meet' ? 'meet' : 'today', farName)! : OFFLINE);
    }
    setBusy(false);
    return ok;
  };
  const start = async () => {
    fx.tap();
    askMotion(); // 押した瞬間に聞く（先に通信すると、iPhoneでは聞けなくなる）
    active.current = true;
    await leaving;
    await act('link_start');
    if (code) await act('link_join', { p_code: code });
  };
  // 遠隔は、開いたらすぐ呼ぶ（または出る）
  const callFar = async (to?: Friend[]) => {
    if (!far) return;
    setPicking(false);
    active.current = true;
    await leaving;
    const ok = await (far.call ? act(far.group ? 'group_answer' : 'remote_answer', { p_call: far.call, p_ok: true })
      : far.group ? act('group_call', { p_group: far.id, p_ids: (to ?? []).map((f) => f.id) }) : act('remote_call', { p_to: far.id }));
    if (!ok) active.current = false;
    else if (!active.current) leaving = call('link_leave').catch(() => {}); // つながる前に閉じた
    live.refreshCalls();
  };
  useEffect(() => {
    if (!picking) callFar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const join = (c: string) => { setScan(false); setTyped(''); setAdding(false); act('link_join', { p_code: c }); };

  // ---------- いまどの段階か ----------
  const people = ls?.people ?? [];
  const n = people.length;
  const group = [...people.filter((p) => p.id === live.myId), ...people.filter((p) => p.id !== live.myId)]
    .map((p) => (p.id === live.myId ? st.me : toFriend(p)));
  const meReady = !!people.find((p) => p.id === live.myId)?.ready;
  const allReady = n >= 2 && people.every((p) => p.ready);
  // 遠隔の相手: calling=呼んでいる、declined=出られない、left=つながったあとに切った
  const farStep = !isFar || !ls || n >= 2 || ls.postId ? null : farCall?.status === 'answered' ? 'left' : farCall?.status ?? 'calling';
  const here = !isFar || !!farCall?.here;
  const step = !ls ? 'idle' : farStep ? 'far' : isFar ? 'shoot' : ls.take > 0 || meReady ? 'shoot' : n < 2 || adding ? 'search' : 'found';
  useEffect(() => { setAdding(false); }, [n]);

  useShake(step === 'search', () => { fx.tap(); run('link_shake').catch(() => setMsg(OFFLINE)); });

  // ---------- 同時シャッター ----------
  const cam = useRef<CameraView>(null);
  const camReady = useRef(false);
  const [camSeen, setCamOn] = useState(false);
  // どちらから撮るか。会うリンクは全員で1つ（最初は外カメから）。遠隔リンクは1人ずつ自分のぶんだけ（最初は、つながったときに顔が見えるように内カメから）
  const [ownFirst, setOwnFirst] = useState(true);
  const innerFirst = isFar ? ownFirst : !!ls?.innerFirst;
  // フィルムの色（全員で1つ。撮ったあとに選ぶ）。どちらの写真を見せるかはサーバーが決めて、shot と back に入れてくれる
  const film = !!ls?.film;
  const setFilm = (p_on: boolean) => { act('link_film', { p_on }); };
  const first = innerFirst ? 'front' : 'back';
  const want = useRef<'back' | 'front'>(first); // シャッターの瞬間の値を使う
  want.current = first;
  // いつも、外カメと内カメの2枚を続けて撮る。どちらから撮っても、最初は外カメが表。多くのスマホのブラウザは2つを同時に使えないので、切りかえる
  const [lens, setLens] = useState<'back' | 'front'>('back');
  const onReady = useRef<(() => void) | null>(null);
  const turnTo = (to: 'back' | 'front') => new Promise<void>((ok) => {
    const giveUp = setTimeout(ok, 3500); // カメラが1つしかないと、切りかわった合図が来ない
    onReady.current = () => { clearTimeout(giveUp); onReady.current = null; setTimeout(ok, 400); }; // 明るさが合うまで少し待つ
    setLens(to);
  });
  const [space, setSpace] = useState({ width: 0, height: 0 });
  // 遠隔のビデオ通話。映すのは自分が選んだほう（先に撮るほう）のカメラ。カメラがついた人（1度でも ready になった人）とつなぐ
  const video = isFar && canVideo();
  const appVideo = video && Platform.OS !== 'web'; // アプリ版は、撮る瞬間だけいつものカメラ（CameraView）に切りかえる
  const lit = useRef(new Set<string>()).current;
  people.forEach((p) => { if (p.ready) lit.add(p.id); });
  lit.forEach((x) => { if (!people.some((p) => p.id === x)) lit.delete(x); });
  const fc = useFarCall({ on: video && step === 'shoot', me: live.myId, session: ls?.id, peers: people.filter((p) => p.id !== live.myId && lit.has(p.id)).map((p) => p.id), side: first });
  const fcRef = useRef(fc);
  fcRef.current = fc;
  const [perm, askPerm] = useCameraPermissions();
  const [count, setCount] = useState(0);
  const [sending, setSending] = useState(false);
  const [facing, setFacing] = useState<'back' | 'front' | null>(null); // 1枚目を撮り終えて、切りかえているほうのカメラ
  // 撮っていない間は、先に撮るほうのカメラを見せておく
  useEffect(() => { if (!sending) setLens(first); }, [first, sending]);
  const [sent, setSent] = useState(0); // 自分の写真を送り終わった（または撮れなかった）回
  const [, tick] = useState(0);
  const take = ls?.take ?? 0;
  const camOn = video ? fc.started : camSeen;
  const shooting = take > 0 && sent < take;
  const { turn: turnFar, retry: retryFar } = fc;
  const camUp = fc.started;
  const { hold: holdFar } = fc;
  // 通話には、選んだほうのカメラ（先に撮るほう）を映す。アプリ版は、撮る瞬間の少し前（aim）に、いつものカメラにゆずる
  const [aim, setAim] = useState(false);
  useEffect(() => { if (video && camUp && !sending) (aim ? holdFar() : turnFar(first)).catch(() => {}); }, [video, camUp, sending, aim, first, turnFar, holdFar]);
  const appCam = appVideo && aim && fc.held;
  useEffect(() => { if (appVideo && !appCam) camReady.current = false; }, [appVideo, appCam]);
  // 閉じていた相手が戻ってきたら、つなぎ直す
  const gone = (farCall?.away ?? []).join() + !!farCall?.here;
  useEffect(() => { if (video) retryFar(); }, [video, gone, retryFar]);
  // 遠隔は、出たことが「いっしょに撮る」の返事。カメラがついたら準備完了にする
  const ids = people.map((p) => p.id).join();
  useEffect(() => {
    if (isFar && step === 'shoot' && camOn && !meReady && !take) run('link_ready', { p_ids: ids.split(',') }).catch(() => {});
  }, [isFar, step, camOn, meReady, take, ids, run]);
  // 遠隔でつながった瞬間: 点線の輪が寄ってくる
  const [joined, setJoined] = useState(false);
  const linked = isFar && step === 'shoot';
  useEffect(() => {
    if (!linked) return;
    setJoined(true);
    if (!video && !perm?.granted) askPerm();
    const snap = setTimeout(() => { fx.snap(); linkSound(2); }, 520);
    const t = setTimeout(() => setJoined(false), 2000);
    return () => { clearTimeout(snap); clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linked]);
  // グループで、あとから出た人が入ってきた
  const far1 = useRef(0);
  useEffect(() => {
    if (room && linked && far1.current >= 2 && n > far1.current) { fx.snap(); linkSound(n); }
    far1.current = linked ? n : 0;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n, linked]);
  const session = ls?.id;
  useEffect(() => {
    if (!take || !ls?.shootAt || !session) return;
    const at = Date.parse(ls.shootAt) - offset.current.ms;
    if (at < Date.now() - 1500) { setSent(take); return; }
    const timers: ReturnType<typeof setTimeout>[] = [];
    [3, 2, 1].forEach((k) => timers.push(setTimeout(() => { setCount(k); fx.tick(); }, at - k * 1000 - Date.now())));
    if (appVideo) timers.push(setTimeout(() => setAim(true), at - 1300 - Date.now()));
    timers.push(setTimeout(async () => {
      setCount(0);
      setSending(true);
      const one = want.current;
      const two = one === 'back' ? 'front' as const : 'back' as const;
      setFacing(two);
      try {
        if (appVideo) for (let i = 0; i < 30 && !camReady.current; i++) await new Promise<void>((ok) => { setTimeout(ok, 100); }); // カメラがつくのを待つ
        if ((!video || appVideo) && (!cam.current || !camReady.current)) throw new Error('camera');
        if (video && !appVideo) await fcRef.current.turn(one);
        const folder = `link/${session}/${live.myId}`;
        const snap = async (side: 'back' | 'front') => {
          fx.shutter();
          if (video && !appVideo) { const uri = await fcRef.current.snap(); fx.pop(); return uri; }
          const pic = await cam.current!.takePictureAsync({ quality: 0.8, isImageMirror: side === 'front' });
          fx.pop();
          return pic!.uri;
        };
        const send = (uri: string) => { const p = uploadShot(folder, uri, 1080, SHOT); p.catch(() => {}); return p; }; // 失敗は下の await で受け取る
        // 外カメはなくてはいけない。内カメは、撮れなくても外カメだけで送る（どちらを表にするかは、撮ったあとに選ぶ）
        let front: ReturnType<typeof uploadShot> | null = null;
        let back: ReturnType<typeof uploadShot> | null = null;
        let noBack = false, badBack = false;
        for (const side of [one, two]) {
          try {
            if (side !== one) await (video && !appVideo ? fcRef.current.turn(side).then(() => new Promise<void>((ok) => { setTimeout(ok, 400); })) : turnTo(side)); // 明るさが合うまで少し待つ
            const p = send(await snap(side));
            if (side === 'back') front = p; else back = p;
          } catch (e) {
            if (side === 'back') throw e;
            noBack = true;
          }
        }
        setFacing(null);
        const inner = await (back as ReturnType<typeof uploadShot> | null)?.catch((e) => { noBack = true; badBack = stopped(e); return null; }) ?? null;
        const outer = await front!;
        await run('link_photo', { p_take: take, p_path: outer.path, p_back: inner?.path ?? null, p_film: outer.film, p_film_back: inner?.film ?? null });
        if (badBack) setMsg('内カメの写真は、はだかなどが写っているかもしれないので自動で止めました。あなたの写真は表だけです');
        else if (noBack) setMsg('内カメで撮れなかったので、あなたの写真は表だけです');
      } catch (e) {
        setMsg(stopped(e) ? 'はだかなどが写っているかもしれないので、あなたの写真を自動で止めました。撮りなおしてみてね' : (e as Error).message === 'camera' ? 'カメラが使えなかったので、あなたの写真は入りません' : '写真を送れませんでした');
      }
      setFacing(null);
      setAim(false);
      setSending(false);
      setSent(take);
    }, at - Date.now()));
    // 15秒たってもそろわない人がいたら、いる分だけで投稿できる
    timers.push(setTimeout(() => tick((x) => x + 1), at + 15500 - Date.now()));
    return () => { timers.forEach(clearTimeout); setAim(false); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [take, session]);

  const shots = [...people.filter((p) => p.id === live.myId), ...people.filter((p) => p.id !== live.myId)].filter((p) => p.shot);
  const missing = people.filter((p) => !p.shot);
  const late = !!ls?.shootAt && Date.now() + offset.current.ms > Date.parse(ls.shootAt) + 15000;
  // だれかが「撮り直す」を押すと、全員が撮る前の画面に戻る（さっきの写真は、もう一度撮るまで残っている）
  const again = !!ls?.again && !ls.postId;
  const compose = take > 0 && sent === take && !again;
  const canPost = shots.length >= 2 && (!missing.length || late);
  const canRetake = n <= 3 || (late && missing.length > 0);
  const photo: Photo = { kind: 'composite', parts: shots.map((p) => ({ kind: 'uri', uri: urlOf(p.shot) ?? '' })) };
  // 自分の写真は、内カメも撮れていれば、押して裏返せる（見えているほうが表）
  const own = shots[0]?.id === live.myId && shots[0].back ? shots[0] : null;
  const innerFront = !!ls?.innerFront;
  const pic = (p: string | null): Photo => ({ kind: 'uri', uri: urlOf(p) ?? '' });
  const turner = own && <TurnPhoto key={take} outer={pic(innerFront ? own.back : own.shot)} inner={pic(innerFront ? own.shot : own.back)} on={innerFront} onTurn={(p_inner) => act('link_front', { p_inner })} top={shots.length > 4} />;

  // だれかが投稿しても、自分のタイトルを決めるまでは閉じない
  const postId = ls?.postId;
  useEffect(() => {
    if (!postId || !done) return;
    active.current = false;
    (async () => {
      await call('link_leave').catch(() => {});
      await live.refresh();
      onClose();
      st.show(`${st.names(group.slice(1).map((g) => g.id)) || group.slice(1).map((g) => g.name).join('・')}${isFar ? 'と遠隔リンクしました！' : 'と投稿しました！'}`);
      setTimeout(() => st.setShareId(postId), Platform.OS === 'web' ? 50 : 450);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postId, done]);

  const others = group.slice(1).map((g) => g.name).join('・');
  const nameOf = (xs: string[]) => xs.map((x) => people.find((p) => p.id === x)?.name ?? st.friend(x)?.name ?? '').filter(Boolean).join('・');
  const away = room ? (farCall?.away ?? []).filter((x) => x !== live.myId && people.some((p) => p.id === x)) : [];
  const ringing = room ? (farCall?.ringing ?? []).flatMap((x) => st.friend(x) ?? []) : [];
  const awayName = room ? nameOf(away) : farName;
  /** 画面を閉じたままの人を外して、いる人だけで撮る */
  const skip = async () => { fx.tap(); for (const p_id of away) await act('link_remove', { p_id }); };
  const finder = <CameraView ref={cam} style={{ flex: 1 }} facing={lens} mirror={lens === 'front'} onCameraReady={() => { camReady.current = true; setCamOn(true); onReady.current?.(); }} />;
  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
      <View style={s.head}>
        <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="閉じる"><Text style={{ color: C.ink, fontSize: 26 }}>×</Text></Pressable>
        <Text style={{ color: C.ink, fontWeight: '800', fontSize: 16 }}>{room ? 'グループ遠隔リンク' : isFar ? '遠隔リンク' : 'リンクして撮る'}</Text>
        <View style={{ width: 26 }} />
      </View>
      {msg ? <Text accessibilityRole="alert" style={{ color: C.ink, backgroundColor: C.surface, padding: 12, marginHorizontal: 20, borderRadius: 12, textAlign: 'center' }}>{msg}</Text> : null}

      {step !== 'shoot' && (
        <ScrollView contentContainerStyle={{ padding: 20, gap: 18, paddingBottom: insets.bottom + 40, flexGrow: 1 }} keyboardShouldPersistTaps="handled">
          {step === 'idle' && picking && <PickCallees silent={!video} name={farName} fs={mates} on={callees} setOn={setCallees} onCall={() => { fx.tap(); if (!video && !perm?.granted) askPerm(); callFar(callees); }} onClose={onClose} />}
          {step === 'idle' && isFar && !picking && (
            <View style={{ flex: 1, justifyContent: 'center', gap: 18 }}>
              {busy ? <Sub style={{ textAlign: 'center', fontSize: 14 }}>つないでいます…</Sub> : <Button size="lg" variant="outline" onPress={onClose}><UIText>とじる</UIText></Button>}
            </View>
          )}
          {step === 'far' && far && <FarCalling fs={far.group ? ringing : [st.friend(far.id)].filter((f): f is Friend => !!f)} group={far.group ? farName : undefined} status={farStep!} onClose={onClose} />}
          {step === 'idle' && !isFar && (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18 }}>
              <BigRings joined={false} />
              <Text style={s.big}>{code ? '友達が待っています' : '今日会った人と\nスマホを重ねて、軽く振ろう'}</Text>
              <Sub style={{ textAlign: 'center', fontSize: 13 }}>何人でもいっしょにリンクできます。{'\n'}リンクしたら、全員のスマホで同時に撮ります</Sub>
              <Button size="lg" className="self-stretch" disabled={busy} onPress={start}><UIText>{code ? '集まりに入る' : 'リンクをはじめる'}</UIText></Button>
            </View>
          )}

          {step === 'search' && ls && (scan ? <ScanQR onClose={() => setScan(false)} onFound={(i) => { if (i.kind === 'link') join(i.value); else { setScan(false); setMsg('それは友達追加のQRコードです。相手に「リンクして撮る」を開いてもらってね'); } }} /> : (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 }}>
              <Pulse />
              <Text style={s.big}>重ねたまま、いっしょに振って…</Text>
              <Sub style={{ textAlign: 'center' }}>うまくつながらないときは、QRコードか番号でも入れます</Sub>
              <QR text={inviteUrl({ kind: 'link', value: ls.code })} size={150} />
              <Text style={{ color: C.ink, fontSize: 28, fontWeight: '800', letterSpacing: 4 }} accessibilityLabel={`番号 ${ls.code}`}>{ls.code.slice(0, 3)} {ls.code.slice(3)}</Text>
              <View style={{ flexDirection: 'row', gap: 8, alignSelf: 'stretch' }}>
                <Input value={typed} onChangeText={(t) => setTyped(t.normalize('NFKC').replace(/\D/g, '').slice(0, 6))} placeholder="相手の番号を入れる" keyboardType="number-pad" className="flex-1" />
                <Button disabled={typed.length !== 6 || busy} onPress={() => join(typed)}><UIText>入る</UIText></Button>
              </View>
              <Button variant="outline" className="self-stretch" onPress={() => setScan(true)}><UIText>相手のQRコードを読む</UIText></Button>
              {adding && <Button variant="ghost" onPress={() => setAdding(false)}><UIText>もどる</UIText></Button>}
            </View>
          ))}

          {step === 'found' && ls && (
            <View style={{ flex: 1, gap: 18, justifyContent: 'center' }}>
              <Text style={s.big}>{n}人がつながりました</Text>
              <LinkChain people={group} shown={shown} />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
                {group.slice(1).map((f) => (
                  <View key={f.id} style={s.chip}>
                    <Avatar f={f} size={28} />
                    <Text style={{ color: C.ink, fontWeight: '700' }}>{f.name}</Text>
                    <Pressable hitSlop={8} onPress={() => act('link_remove', { p_id: f.id })} accessibilityLabel={`${f.name}を外す`}><Text style={{ color: C.muted, fontSize: 16 }}>×</Text></Pressable>
                  </View>
                ))}
                <Pressable style={s.add} onPress={() => setAdding(true)}><Text style={{ color: C.accent, fontWeight: '700', fontSize: 13 }}>＋ ほかの人も追加</Text></Pressable>
              </View>
              <Button size="lg" disabled={busy} onPress={() => { fx.tap(); if (!perm?.granted) askPerm(); act('link_ready', { p_ids: people.map((p) => p.id) }); }}><UIText>{n}人で撮る</UIText></Button>
              <Sub style={{ textAlign: 'center' }}>いっしょに撮ると友達になります。知らない人がいたら × で外してね</Sub>
            </View>
          )}
        </ScrollView>
      )}

      {step === 'shoot' && ls && (
        <View style={{ flex: 1 }}>
          {/* 撮り直しですぐ使えるように、確認の画面の間もカメラはつけたまま */}
          <View style={{ flex: 1, margin: 16, alignItems: 'center', justifyContent: 'center' }} onLayout={(e) => setSpace(e.nativeEvent.layout)}>
            {video && <FarStage people={[...group.slice(1), group[0]]} mine={fc.mine} lines={fc.lines} away={room ? away : here ? [] : group.slice(1).map((g) => g.id)} shoot={shooting} camera={appCam && finder} aiming={fc.aiming} width={space.width} height={space.height} />}
            {/* 枠は写真と同じ形にして、見えたとおりに写るようにする */}
            <View style={[{ width: Math.min(space.width, space.height * SHOT), aspectRatio: SHOT, borderRadius: 22, overflow: 'hidden', backgroundColor: video ? 'transparent' : C.ink }, video && { position: 'absolute', width: space.width, height: space.height, aspectRatio: undefined }]} pointerEvents={video && !fc.blocked ? 'none' : 'auto'}>
              {video ? fc.blocked && (
                <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14, backgroundColor: C.ink }}>
                  <Text style={{ color: '#fff', textAlign: 'center', lineHeight: 22 }}>カメラが使えません。ブラウザの設定で、カメラとマイクを許可してください</Text>
                  <Button className="bg-white" onPress={fc.start}><UIText className="text-black">もう一度ためす</UIText></Button>
                </View>
              ) : perm?.granted ? finder : (
                <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14 }}>
                  <Text style={{ color: '#fff', textAlign: 'center', lineHeight: 22 }}>{perm && !perm.canAskAgain ? 'スマホの設定で、カメラを許可してください' : 'いっしょに撮るためにカメラを使います'}</Text>
                  {(!perm || perm.canAskAgain) && <Button className="bg-white" onPress={askPerm}><UIText className="text-black">カメラを使う</UIText></Button>}
                </View>
              )}
              {facing && (
              <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,.35)' }]}>
                <Text accessibilityLiveRegion="polite" style={{ color: '#fff', fontSize: 28, lineHeight: 40, fontWeight: '900', textAlign: 'center' }}>そのまま！{'\n'}つぎは{facing === 'front' ? '内カメ' : '外カメ'}</Text>
              </View>
            )}
            {count > 0 && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}><Text style={{ color: '#fff', fontSize: 150, fontWeight: '900', textShadowColor: 'rgba(0,0,0,.5)', textShadowRadius: 16 }}>{count}</Text></View>}
            </View>
          </View>
          <View style={{ alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingBottom: insets.bottom + 24, minHeight: 170 }}>
            {take > 0 && !again ? <Sub style={{ fontSize: 14, textAlign: 'center' }}>{facing ? (facing === 'front' ? 'あなたの顔を撮ります' : '外カメの写真を撮ります') : sending ? '写真を送っています…' : `${pair ? '2人' : 'みんな'}の画面${isFar ? 'で' : 'も'}同じカウント中${innerFirst ? '。内カメのあと、外カメも撮ります' : '。外カメのあと、内カメも撮ります'}`}</Sub> : (
              <>
                <Sub style={{ textAlign: 'center', fontSize: 13, lineHeight: 20 }}>
                  {isFar ? (!here && awayName ? `${awayName}の画面が閉じています。戻ってくると撮れます` : !allReady ? (meReady ? `${room ? nameOf(people.filter((p) => !p.ready).map((p) => p.id)) : farName}のカメラがつくのを待っています` : 'カメラの準備をしています')
                    : pair ? 'どちらかが押せばOK。2人のスマホが同時に撮ります' : `誰か1人が押せばOK。${n}人のスマホが同時に撮ります${ringing.length ? `\n${ringing.map((f) => f.name).join('・')}は呼び出し中。撮ると、あとから入れません` : n > 3 ? '\n4人以上は撮り直しなしの一発勝負！' : ''}`) : allReady ? `誰か1人が押せばOK。${n}人のスマホが同時に撮ります${n > 3 ? '\n4人以上は撮り直しなしの一発勝負！' : ''}` : `${people.filter((p) => !p.ready).map((p) => p.name).join('・')}が「${n}人で撮る」を押すのを待っています`}
                </Sub>
                {away.length > 0 && n - away.length >= 2 && <Button variant="outline" disabled={busy} onPress={skip}><UIText>{awayName}なしで撮る</UIText></Button>}
                <FirstLens inner={innerFirst} onChange={(p_on) => { if (isFar) setOwnFirst(p_on); else act('link_inner_first', { p_on }); }} />
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 40 }}>
                  {video && (
                    <Pressable onPress={() => { fx.tap(); fc.setMic(!fc.mic); }} disabled={!fc.voice} accessibilityRole="switch" accessibilityState={{ checked: fc.mic }} aria-checked={fc.mic} accessibilityLabel="マイク"
                      style={{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: fc.mic ? C.surface2 : C.ink }}><MicIcon on={fc.mic} /></Pressable>
                  )}
                  <Pressable style={[s.shutter, !(allReady && here) && { opacity: 0.25 }]} disabled={!allReady || !here || busy} onPress={() => { fx.tap(); act('link_shoot'); }} accessibilityRole="button" accessibilityLabel="撮る"><View style={s.shutterIn} /></Pressable>
                  {video && <View style={{ width: 52 }} />}
                </View>
                {again && <Pressable disabled={busy} hitSlop={8} onPress={() => { fx.tap(); act('link_again', { p_on: false }); }} accessibilityRole="button"><Text style={{ color: C.muted, fontSize: 14, fontWeight: '700' }}>さっきの写真に戻る</Text></Pressable>}
              </>
            )}
          </View>

          {isFar && joined && (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', gap: 14 }]}>
              {room ? <GroupRings me={group[0]} fs={[...group.slice(1), ...ringing]} joined={group.slice(1)} intro /> : group[1] && <DashedLink a={group[0]} b={group[1]} />}
              <Text style={s.big}>{room ? group.slice(1).map((g) => g.name).join('・') : farName}とつながりました</Text>
            </View>
          )}

          {compose && (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: C.bg }]}>
              <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20, gap: 14 }} keyboardShouldPersistTaps="handled">
                {shots.length > 0 && (
                  <View>
                    <Together photo={photo} first={turner} labels={shots.map((p) => p.name)} style={{ borderRadius: 16 }} />
                    {isFar && <FarTag />}
                  </View>
                )}
                {!postId && shots.length > 0 && <FilmSwitch on={film} onChange={setFilm} />}
                {postId ? <Sub style={{ textAlign: 'center' }}>投稿されました。あなたのタイトルも付けられます</Sub> : missing.length > 0 && <Sub style={{ textAlign: 'center' }}>{missing.map((p) => p.name).join('・')}の写真{late ? 'は届きませんでした' : 'を待っています…'}</Sub>}
                <Card className="flex-row items-center gap-2.5 px-4 py-1">
                  <Text style={{ color: C.accent, fontWeight: '900', fontSize: 18 }}>{shortDate(0)}</Text>
                  <Input value={title} onChangeText={setTitle} placeholder="今日にタイトルをつけるなら？（なくてもOK）" className="flex-1 border-0 bg-transparent px-0" maxLength={30} />
                </Card>
                {postId ? null : canRetake ? (
                  <Button variant="outline" size="lg" disabled={busy || (missing.length > 0 && !late)} onPress={() => { fx.tap(); act('link_again', { p_on: true }); }}><UIText>{pair ? '2人で撮り直す' : 'みんなで撮り直す'}</UIText></Button>
                ) : <Sub style={{ textAlign: 'center' }}>4人以上は一発勝負。この1枚が今日の思い出です</Sub>}
                <Sub style={{ textAlign: 'center' }}>タイトルは1人ずつ付けられます。{postId ? '' : isFar ? `\n${pair ? 'どちらかが投稿すると、2人' : '誰か1人が投稿すると、みんな'}の友達に見えます` : `\n誰か1人が投稿すると、${others}と友達になり、みんなの友達に見えます`}</Sub>
              </ScrollView>
              {/* 投稿するボタンは、いつも画面のいちばん下 */}
              <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: insets.bottom + 16, backgroundColor: C.bg }}>
                <Button size="lg" disabled={!(canPost || postId) || busy} onPress={async () => { if (await act('link_post', { p_title: title.trim() })) setDone(true); }}><UIText>{postId ? 'これでOK' : `${n}人の今日の投稿にする`}</UIText></Button>
              </View>
            </View>
          )}
        </View>
      )}
    </View>
  );
}
