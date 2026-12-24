import React, { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, PALETTE } from '../theme';
import { fx } from '../fx';
import { Logo, Sub } from '../components/ui';
import { BirthdayPicker, HANDLE, HANDLE_HELP } from '../components/BirthdayPicker';
import { Button } from '../components/nativecn/Button';
import { Input } from '../components/nativecn/Input';
import { Text as UIText } from '../components/nativecn/Text';
import { call, sb } from '../live/supabase';
import { invited } from '../live/invite';

const RED = '#d92d3a';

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

/** 新しく始める / ログイン */
export function AuthScreen() {
  const [mode, setMode] = useState<'new' | 'login'>('new');
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const isNew = mode === 'new';
  const ok = /^\S+@\S+\.\S+$/.test(email.trim()) && pass.length >= 8;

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
          : error.code === 'weak_password' ? 'もう少し長くて推測されにくいパスワードにしてください'
            : error.code === 'email_address_invalid' ? 'このメールアドレスは使えません'
              : error.status === 429 ? '少し時間をおいて、もう一度ためしてください'
                : 'うまくいきませんでした。電波のいいところでもう一度ためしてください');
    } else if (!data.session) {
      setErr('いまは登録を受けつけていません。Linxを教えてくれた人に知らせてください');
    }
  };

  return (
    <Frame title={isNew ? '会った日を、\nいっしょに残そう' : 'おかえりなさい'}
      sub={isNew ? (invited() ? '友達から招待が届いています。アカウントを作るとつながれます' : '友達とつながって、いっしょに撮るためのアカウントを作ります') : '登録したメールアドレスで入れます'}>
      <Field label="メールアドレス">
        <Input value={email} onChangeText={setEmail} placeholder="name@example.com" autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" />
      </Field>
      <Field label="パスワード">
        <Input value={pass} onChangeText={setPass} secureTextEntry placeholder="8文字以上" autoCapitalize="none" autoComplete={isNew ? 'new-password' : 'current-password'} onSubmitEditing={go} />
        {isNew && <Sub>パスワードの再設定はまだできないので、忘れないようにしてください</Sub>}
      </Field>
      {err ? <Text style={{ color: RED, lineHeight: 20 }} accessibilityRole="alert">{err}</Text> : null}
      <Button size="lg" disabled={!ok || busy} onPress={go}><UIText>{busy ? '少し待ってね…' : isNew ? 'アカウントを作る' : 'ログイン'}</UIText></Button>
      <Pressable onPress={() => { fx.tap(); setErr(''); setMode(isNew ? 'login' : 'new'); }} hitSlop={10} style={{ alignSelf: 'center', padding: 8 }} accessibilityRole="button">
        <Text style={{ color: C.ink, fontWeight: '700' }}>{isNew ? 'もうアカウントがある人はログイン' : '新しくアカウントを作る'}</Text>
      </Pressable>
    </Frame>
  );
}

/** 登録したあと1回だけ: 名前・ID・誕生日 */
export function ProfileSetup({ onDone }: { onDone: () => Promise<void> }) {
  const [name, setName] = useState('');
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
    } catch {
      setErr('うまく保存できませんでした。もう一度ためしてください');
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
