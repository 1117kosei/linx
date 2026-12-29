import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { C, PALETTE } from '../theme';
import { fx } from '../fx';
import { Logo, Sub } from '../components/ui';
import { BirthdayPicker, HANDLE, HANDLE_HELP } from '../components/BirthdayPicker';
import { Button } from '../components/nativecn/Button';
import { Input } from '../components/nativecn/Input';
import { Text as UIText } from '../components/nativecn/Text';
import { call, sb } from '../live/supabase';
import { invited, outsideUrl } from '../live/invite';
import { Agree } from '../components/Rules';
import { AppleLogin } from '../components/AppleLogin';
import { goGoogle, googleError, googleOn, inApp } from '../live/google';
import { resetter, sendCode } from '../live/reset';

const RED = '#d92d3a';
const EMAIL = /^\S+@\S+\.\S+$/;
const RETRY = 'うまくいきませんでした。電波のいいところでもう一度ためしてください';
const WAIT = '少し時間をおいて、もう一度ためしてください';
const WEAK = 'もう少し長くて推測されにくいパスワードにしてください';

export function WaitScreen({ failed, onRetry }: { failed?: boolean; onRetry?: () => void }) {
  return (
    <View style={{ flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', gap: 20, padding: 24 }}>
      <Logo />
      {failed ? (
        <>
          <Text style={{ color: C.ink }}>サーバーにつながりませんでした</Text>
          <Button variant="outline" onPress={onRetry}><UIText>もう一度</UIText></Button>
        </>
      ) : <ActivityIndicator color={C.ink} />}
    </View>
  );
}

function Frame({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 28, paddingBottom: insets.bottom + 40, paddingHorizontal: 20, gap: 18 }} keyboardShouldPersistTaps="handled">
        <Logo />
        <View style={{ gap: 6, marginTop: 28, marginBottom: 6 }}>
          <Text style={{ color: C.ink, fontSize: 26, lineHeight: 36, fontWeight: '800' }}>{title}</Text>
          <Sub style={{ fontSize: 14, lineHeight: 21 }}>{sub}</Sub>
        </View>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <View style={{ gap: 6 }}><UIText className="font-bold">{label}</UIText>{children}</View>
);

const GoogleMark = () => (
  <Svg width={20} height={20} viewBox="0 0 48 48">
    <Path fill="#4285F4" d="M45.1 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h11.8a10.1 10.1 0 0 1-4.4 6.6v5.5h7.1c4.2-3.8 6.6-9.5 6.6-16.1z" />
    <Path fill="#34A853" d="M24 46c6 0 11-2 14.6-5.4l-7.1-5.5c-2 1.3-4.5 2.1-7.5 2.1-5.7 0-10.6-3.9-12.3-9.1H4.3v5.7A22 22 0 0 0 24 46z" />
    <Path fill="#FBBC05" d="M11.7 28.1a13.2 13.2 0 0 1 0-8.4V14H4.3a22 22 0 0 0 0 19.8z" />
    <Path fill="#EA4335" d="M24 10.8c3.2 0 6.1 1.1 8.4 3.3l6.3-6.3A22 22 0 0 0 4.3 14l7.4 5.7c1.7-5.2 6.6-8.9 12.3-8.9z" />
  </Svg>
);

/** Googleで続ける。LINEなどの中ではGoogleが止めるので、いつものブラウザで開き直すように案内する */
function GoogleLogin({ onError }: { onError: (s: string) => void }) {
  const [on, setOn] = useState(false);
  const [copied, setCopied] = useState(false);
  const [app] = useState(inApp);
  useEffect(() => { googleOn().then(setOn); }, []);
  if (!on) return null;
  return (
    <View style={{ gap: 14 }}>
      {app === 'other' ? (
        <View style={{ gap: 10, padding: 16, borderRadius: 18, backgroundColor: C.surface }}>
          <Text style={{ color: C.ink, lineHeight: 21 }}>Googleで続けるには、SafariかChromeで開いてください</Text>
          <Button variant="outline" onPress={() => { navigator.clipboard?.writeText(outsideUrl()).then(() => setCopied(true), () => onError('コピーできませんでした。右上のメニューからブラウザで開いてください')); }}>
            <UIText>{copied ? 'コピーしました。ブラウザに貼ってね' : 'URLをコピー'}</UIText>
          </Button>
        </View>
      ) : (
        <Button variant="outline" size="lg" onPress={() => {
          fx.tap();
          if (app === 'line') { location.href = outsideUrl(); return; }
          goGoogle().catch(() => onError('Googleにつながりませんでした。もう一度ためしてください'));
        }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><GoogleMark /><UIText>{app === 'line' ? 'ブラウザで開いてGoogleで続ける' : 'Googleで続ける'}</UIText></View>
        </Button>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1, height: 1, backgroundColor: C.line }} /><Sub>または</Sub><View style={{ flex: 1, height: 1, backgroundColor: C.line }} />
      </View>
    </View>
  );
}

const TextLink = ({ onPress, disabled, children }: { onPress: () => void; disabled?: boolean; children: string }) => (
  <Pressable onPress={() => { fx.tap(); onPress(); }} disabled={disabled} hitSlop={6} style={{ alignSelf: 'center', padding: 8 }} accessibilityRole="button"><Sub>{children}</Sub></Pressable>
);

/** 送り直せるようになるまでの秒数（サーバーも、同じ人へは60秒に1回しか送らない） */
const AGAIN = 60;

/** パスワードを忘れた: メールに番号を送る → 番号と新しいパスワードを入れる → そのままログイン */
function ForgotScreen({ email, setEmail, onBack }: { email: string; setEmail: (s: string) => void; onBack: () => void }) {
  const [sent, setSent] = useState(false);
  const [left, setLeft] = useState(0);
  const [code, setCode] = useState('');
  const [pass, setPass] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const reset = useRef(resetter()).current;
  const to = email.trim();
  const ok = sent ? /^\d{6,10}$/.test(code) && pass.length >= 8 && again === pass : EMAIL.test(to);
  const differs = !!again && !pass.startsWith(again);
  useEffect(() => {
    if (!left) return;
    const t = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);

  const run = async (job: () => Promise<void>) => {
    if (busy) return;
    fx.tap();
    setBusy(true);
    setErr('');
    await job().catch(() => setErr(RETRY));
    setBusy(false);
  };
  const send = () => run(async () => {
    const error = await sendCode(to);
    if (error) { setErr(error.status === 429 ? WAIT : RETRY); return; }
    setCode('');
    setSent(true);
    setLeft(AGAIN);
  });
  // うまくいくとログインした画面に切りかわる
  const save = () => run(async () => {
    const error = await reset(to, code, pass);
    if (error) setErr(error.code === 'otp_expired' ? '番号が違うか、時間が切れています。いちばん新しいメールの番号を入れてください' : error.code === 'weak_password' ? WEAK : error.status === 429 ? WAIT : RETRY);
  });
  const go = () => { if (ok) (sent ? save : send)(); };

  return (
    <Frame title={sent ? 'メールを見てください' : 'パスワードを忘れたとき'}
      sub={sent ? `${to} が登録されていれば、番号が届きます。届かないときは、迷惑メールも見てください` : '登録したメールアドレスに、番号を送ります'}>
      {sent ? (
        <>
          <Field label="メールの番号">
            <Input value={code} onChangeText={(t) => setCode(t.normalize('NFKC').replace(/\D/g, ''))} maxLength={12} placeholder="届いた番号" keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" />
          </Field>
          <Field label="新しいパスワード">
            <Input value={pass} onChangeText={setPass} secureTextEntry placeholder="8文字以上" autoCapitalize="none" autoComplete="new-password" onSubmitEditing={go} />
          </Field>
          <Field label="新しいパスワード（もう一度）">
            <Input value={again} onChangeText={setAgain} secureTextEntry placeholder="同じパスワードを入れてください" autoCapitalize="none" autoComplete="new-password" onSubmitEditing={go} />
            {differs && <Sub style={{ color: RED }}>上のパスワードと違います</Sub>}
          </Field>
        </>
      ) : (
        <Field label="メールアドレス">
          <Input value={email} onChangeText={setEmail} placeholder="name@example.com" autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" onSubmitEditing={go} />
        </Field>
      )}
      {err ? <Text style={{ color: RED, lineHeight: 20 }} accessibilityRole="alert">{err}</Text> : null}
      <Button size="lg" disabled={!ok || busy} onPress={go}><UIText>{busy ? '少し待ってね…' : sent ? 'パスワードを変えて入る' : '番号を送る'}</UIText></Button>
      {sent && <TextLink disabled={busy || left > 0} onPress={send}>{left ? `番号をもう一度送る（あと${left}秒）` : '番号をもう一度送る'}</TextLink>}
      <Pressable onPress={() => { fx.tap(); if (sent) { setSent(false); setErr(''); } else onBack(); }} disabled={busy} hitSlop={10} style={{ alignSelf: 'center', padding: 8 }} accessibilityRole="button">
        <Text style={{ color: C.ink, fontWeight: '700' }}>{sent ? 'メールアドレスを直す' : 'ログインにもどる'}</Text>
      </Pressable>
    </Frame>
  );
}

/** 新しく始める / ログイン */
export function AuthScreen() {
  const [mode, setMode] = useState<'new' | 'login' | 'forgot'>('new');
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(googleError);
  const isNew = mode === 'new';
  const ok = EMAIL.test(email.trim()) && pass.length >= 8 && (!isNew || again === pass);
  // 打っている途中では出さず、違う文字になったところで知らせる
  const differs = !!again && !pass.startsWith(again);

  const go = async () => {
    if (!ok || busy) return;
    fx.tap();
    setBusy(true);
    setErr('');
    const cred = { email: email.trim(), password: pass };
    const { data, error } = isNew ? await sb.auth.signUp(cred) : await sb.auth.signInWithPassword(cred);
    setBusy(false);
    if (error) {
      setErr(error.code === 'user_already_exists' ? 'このメールアドレスはもう登録されています。「ログイン」から入ってください'
        : error.code === 'invalid_credentials' ? 'メールアドレスかパスワードが違います'
          : error.code === 'weak_password' ? WEAK
            : error.code === 'email_address_invalid' ? 'このメールアドレスは使えません'
              : error.status === 429 ? WAIT
                : RETRY);
    } else if (!data.session) {
      setErr('いまは登録を受けつけていません。Linxを教えてくれた人に知らせてください');
    }
  };

  if (mode === 'forgot') return <ForgotScreen email={email} setEmail={setEmail} onBack={() => setMode('login')} />;
  return (
    <Frame title={isNew ? '会った日を、\nいっしょに残そう' : 'おかえりなさい'}
      sub={isNew ? (invited() ? '友達から招待が届いています。アカウントを作ると友達申請を送れます' : '友達とつながって、いっしょに撮るためのアカウントを作ります') : '登録したメールアドレスで入れます'}>
      <AppleLogin onError={setErr} />
      <GoogleLogin onError={setErr} />
      <Field label="メールアドレス">
        <Input value={email} onChangeText={setEmail} placeholder="name@example.com" autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" />
      </Field>
      <Field label="パスワード">
        <Input value={pass} onChangeText={setPass} secureTextEntry placeholder="8文字以上" autoCapitalize="none" autoComplete={isNew ? 'new-password' : 'current-password'} onSubmitEditing={go} />
      </Field>
      {isNew && (
        <Field label="パスワード（もう一度）">
          <Input value={again} onChangeText={setAgain} secureTextEntry placeholder="同じパスワードを入れてください" autoCapitalize="none" autoComplete="new-password" onSubmitEditing={go} />
          <Sub style={{ color: differs ? RED : C.muted }}>{differs ? '上のパスワードと違います' : '忘れたときは上のメールアドレスに番号を送るので、届くものにしてください'}</Sub>
        </Field>
      )}
      {err ? <Text style={{ color: RED, lineHeight: 20 }} accessibilityRole="alert">{err}</Text> : null}
      {isNew && <Agree />}
      <Button size="lg" disabled={!ok || busy} onPress={go}><UIText>{busy ? '少し待ってね…' : isNew ? 'アカウントを作る' : 'ログイン'}</UIText></Button>
      {!isNew && <TextLink onPress={() => { setErr(''); setPass(''); setMode('forgot'); }}>パスワードを忘れた</TextLink>}
      <Pressable onPress={() => { fx.tap(); setErr(''); setAgain(''); setMode(isNew ? 'login' : 'new'); }} hitSlop={10} style={{ alignSelf: 'center', padding: 8 }} accessibilityRole="button">
        <Text style={{ color: C.ink, fontWeight: '700' }}>{isNew ? 'もうアカウントがある人はログイン' : '新しくアカウントを作る'}</Text>
      </Pressable>
    </Frame>
  );
}

/** 登録したあと1回だけ: 名前・ID・誕生日 */
export function ProfileSetup({ onDone, name: first }: { onDone: () => Promise<void>; name?: string }) {
  const [name, setName] = useState((first ?? '').slice(0, 20));
  const [handle, setHandle] = useState('');
  const [bd, setBd] = useState<{ month: number; day: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const idOk = HANDLE.test(handle);
  const ok = !!name.trim() && idOk && !!bd;
  const save = async () => {
    if (!ok || busy) return;
    fx.pop();
    setBusy(true);
    setErr('');
    try {
      if (!(await call<boolean>('handle_free', { p_handle: handle }))) {
        setErr(`@${handle} はもう使われています。別のIDにしてください`);
      } else {
        await call('create_profile', { p_name: name.trim(), p_handle: handle, p_month: bd.month, p_day: bd.day, p_color: PALETTE[Math.floor(Math.random() * PALETTE.length)] });
        await onDone();
      }
    } catch (e) {
      setErr((e as Error).message === 'bad_words' ? 'その言葉は、名前やIDに使えません' : 'うまく保存できませんでした。もう一度ためしてください');
    }
    setBusy(false);
  };
  return (
    <Frame title="あなたのことを教えて" sub="あとからプロフィールで変えられます">
      <Field label="名前"><Input value={name} onChangeText={setName} maxLength={20} placeholder="友達に見える名前" /></Field>
      <Field label="ID">
        <Input value={handle} onChangeText={(t) => setHandle(t.toLowerCase().replace(/^@/, ''))} autoCapitalize="none" autoCorrect={false} maxLength={20} placeholder="your_id" />
        <Sub style={{ color: handle && !idOk ? RED : C.muted }}>{handle && !idOk ? HANDLE_HELP : '友達がIDでさがすときに使います'}</Sub>
      </Field>
      <Field label="誕生日">
        <BirthdayPicker value={bd} onChange={setBd} />
        <Sub>友達だけに見えて、カレンダーに出ます</Sub>
      </Field>
      {err ? <Text style={{ color: RED, lineHeight: 20 }} accessibilityRole="alert">{err}</Text> : null}
      <Button size="lg" disabled={!ok || busy} onPress={save}><UIText>{busy ? '少し待ってね…' : 'はじめる'}</UIText></Button>
      <Pressable onPress={() => sb.auth.signOut({ scope: 'local' })} hitSlop={10} style={{ alignSelf: 'center', padding: 8 }} accessibilityRole="button"><Sub>別のアカウントで入る</Sub></Pressable>
    </Frame>
  );
}
