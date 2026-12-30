# Linx スマホアプリ（React Native / Expo）

iPhone と Android の両方で動く Linx のアプリ版です。アカウント・友達・リンクして撮る・今日の投稿・チャットは、本物のサーバー（Supabase）につながっています。

見本データで画面だけ見たいときは、`EXPO_PUBLIC_SUPABASE_URL= npx expo start` のように、サーバーの場所を空にして起動します。

## Mac で動かす（いちばんかんたんな方法）

1. Mac に Node.js を入れる（https://nodejs.org の「LTS」をダウンロードしてインストール）
2. iPhone に App Store から「Expo Go」を入れる
3. Mac のターミナルで次を実行

```bash
git clone https://github.com/1117kosei/linx.git
cd linx/mobile
npm install
npx expo start
```

4. ターミナルに出る QR コードを iPhone のカメラで読むと、Expo Go で Linx が開きます（Mac と iPhone は同じ Wi‑Fi に）

※ Mac に Xcode があれば、ターミナルで `i` を押すと iPhone シミュレーターでも開けます。

## できること（今の版）

- きょう: 誕生日の人の丸アイコン、今日の投稿と、昼12時までは昨日の投稿（大きな日付に入る自分の写真は、今日撮ったものだけ）。友達の写真の好きな所を押すと、自分の誕生日の数字がガラスでつく（1人1個。貼った所から波紋が広がる。別の所を押すか指で動かせる。右の「取り消す」で消す）。全員の数字が見えるのは写っている人だけで、ほかの人には人数も見えない。写っている人は「数字を隠す」で写真だけにできる（投稿ごと、そのスマホの中だけ）。ガラスを描くのは、Web版が `src/glass.ts`、アプリ版が `src/glassSkia.ts`（同じ計算。見た目を変えるときは両方直す）。数字の形を変えたら `node scripts/glass-digits.cjs` で `assets/glass-digits.png` を作り直す
- ＋（離れた2つの輪）: リンクして撮る。振る → 見つかる（何人でも）→ 輪がカチッとはまって振動＋リンクの音 → 3・2・1 で撮る → タイトル（任意）→ 投稿
  - 振ってつながらないときは、QRコードか6けたの番号でも同じ集まりに入れます。全員が「○人で撮る」を押すまで撮れません
- 友達を追加: 会ってリンク・ID・QRコード・招待URL（会ってリンクはその場で友達、ほかは相手がOKしたら友達）
- Sky: リンクの記録を星座で表示。星をタップでその人との思い出
- 誕生日の日: 本人の「今日」だけ、表の数字が風船、裏の数字がろうそくになる（友達の「今日」はいつものまま）。風船を割ると、膜が裂けてしわになりながら落ち（約0.6秒、`src/foil.ts`。スマホアプリ版は `src/components/FoilDom.tsx` で、アプリ全体に重ねた透明な板に描く）、中から届いた写真が飛び出して1枚の画面にちらばる。押すと大きくなる。風船の中は写真だけで、言葉は裏のろうそくを消すと読める。ろうそくの火は書いた人の数だけつき、押すか、画面に息を吹きかけると消える（マイクは音の大きさだけを見て、録音も送信もしない）。誕生日の人のプロフィールの「12.29」も風船になる。描くのは `src/birthdayGL.ts`。デモは `demo/#birthday` で今日が自分の誕生日になる
- 寄せ書き: 誕生日の2日前から「今日」に1人1行ずつ「寄せ書きを書く」が出る。開いたページで、言葉（200文字まで）と、ふたりで撮った写真（6枚まで）を送る。当日に届き、写真は本人と書いた人にだけ見える
- 誕生日のアルバム: 誕生日の日だけ、友達とリンクして撮った写真を10枚までまとめて、1人で「今日」にのせられる（1日1つ、タイトルなし）。風船の中のアルバムか「今日」の「のせる」から選ぶページを開き、もらった写真ははじめから選んである。「今日」では写真をちらして並べ、押した写真が手前に来る（`src/components/AlbumScatter.tsx`）。リンク回数・連続の日・つつくには数えない
- カレンダー（Sky の右上）: 誕生日と記念日だけ。記念日の追加
- チャット: 1対1とグループ（右上の「グループを作る」、自分も入れて8人まで）。右上の電話から遠隔リンク（グループは、会って1回でもリンクした人を呼んで全員で同時に撮る。グループごとに1日1回）。つながっている間は、おたがいの顔と声が届く（スマホどうしを直接つなぐ。`src/live/rtc.ts`・`useFarCall.ts`、部品は `webrtc.tsx` と `webrtc.web.tsx`）。直接つながらない回線では写真だけになる。Expo Go には通話の部品が入っていないので、Expo Go でも写真だけ（見本では、電話と相手側の写真はダミー）
  - グループに入れられるのは自分の友達だけ。メンバーどうしは友達でなくてもよく、名前と写真だけ見える。あとから入った人には、前の話は見えない
  - グループの遠隔リンクは、出た人から入り、撮りはじめたらあとから入れない。画面を閉じたままの人は「◯◯なしで撮る」で外せる
- プロフィール: かんたん版

- つつく（チャットの右上、電話の横の指のボタン）: 相手のスマホに「◯◯からつつかれてます」と通知（チャットか設定でオンにする。iPhoneのWeb版はホーム画面に追加してから。スマホアプリ版は Expo Go では届かず、下の「スマホの通知を動かす」が要る）。同じ人へは1日1回、相手が今日撮っていたら・0〜7時・つつかれ休みの間はつつけない。通知は3人目まで1人ずつ、4人目からは30分ごとにまとめる
- はじめて開いたときに1回だけ、通知の見本を見せて「通知をオンにする」をすすめる（`src/components/PushIntro.tsx`）
- チャットの通知: メッセージが届くと、スマホに名前と本文（120文字まで）を通知。押すとそのチャットが開く。届け先はつつくと同じで、設定の「メッセージの通知」でメッセージだけオフにできる。そのチャットを見ている間は通知しない（`src/live/looking.ts`）。サーバーの `app.tell_chat` はグループにも使える
- 近くにいる友達（プロフィール右上の設定から。アプリ版だけ）: おたがいにオンにした友達が約300m以内にいると、2人に「◯◯が近くにいるかも」と通知。場所や距離は見せない。同じ友達とはだいたい1日1回まで。「今日はオフ」と「鳴らさない場所」（家・学校など。スマホの中だけに保存）がある

- 通報・ブロック: 友達の投稿とコメントの「通報」、プロフィール右上のメニュー。通報した投稿とコメントは、そのスマホには出さなくなる。届いた通報とお問い合わせは、Supabase の SQL Editor で見る（文は `../supabase/migrations/20261230010000_safety.sql` の「通報とお問い合わせ」）。ひどい言葉は、サーバーが止める（同じファイルの `app.bad_words`）
- アカウントの削除（設定の中）: 写真のファイルも、サーバーの中のものも全部消す
- 利用のルールとプライバシーポリシー: `../terms.html` と `../privacy.html`

## まだ見本だけ・準備中のもの

スマホへの通知（つつく・メッセージ・近くにいる友達のほか）、パスワードの再設定。

## 遠隔リンクの顔と声を、スマホアプリで動かす

Expo Go では動きません。スマホをつないで `npx expo run:ios --device` か `npx expo run:android --device` で、自分のアプリとして入れます。撮る間だけ、通話のカメラを放して、いつものカメラで撮ります（声は続きます）。

## スマホの通知を動かす（つつく・メッセージ・近くにいる友達）

Expo Go では動きません（閉じている間の位置と通知が使えないため）。自分のアプリとして入れます。

1. サーバーに `../supabase/migrations/20261227120000_near.sql` と `20261228120000_poke_app.sql`、`20261230030000_chat_push.sql` を流す
2. `npx eas-cli@latest init`（無料のExpoアカウント。`app.json` に projectId が入る。通知の届け先を作るのに必要）
3. 通知の鍵を登録する: iPhone は Apple Developer Program（有料）、Android は Firebase の鍵。`npx eas-cli@latest credentials`
4. スマホをつないで `npx expo run:ios --device` か `npx expo run:android --device`

- 決まりのテスト: `../supabase/tests/near.sql`（使い方はファイルの先頭）
- iPhone では、アプリを上にはらって完全に終わらせると、次に開くまで止まります

## Googleでログインを動かす（スマホアプリ版）

Supabase の Authentication → URL Configuration → Redirect URLs に、次の2つを足します。足すまでは、Googleの画面のあとアプリに戻れません。

- `linx://auth`（自分のアプリとして入れたとき）
- `exp://192.168.*.*:*/--/auth`（Expo Go で試すとき。家の Wi‑Fi の番号が 192.168 で始まる場合）

## Appleでサインインを動かす（iPhoneのアプリ版）

App Store では、Googleログインを出すアプリに、ほかのログインも並べるよう求められます。ボタン（`src/components/AppleLogin.tsx`）は、サーバーでオンにすると出ます。

1. Apple Developer Program（有料）に入り、アプリの ID `app.linx.mobile` で Sign In with Apple をオンにする
2. Supabase の Authentication → Providers → Apple をオンにして、Client IDs に `app.linx.mobile` を入れる（Expo Go でも試すなら `host.exp.Exponent` も）
3. まだ: アカウントを消したときに、Apple側のつながりも切る（Appleの決まり。Apple の鍵ができてから作る）

## サーバー

- `../supabase/migrations/` 表と関数。表は `app` スキーマにあって直接は読めず、アプリは `public` の関数だけを呼びます。だれに何が見えるかはこの中で決めています
- `../supabase/functions/push/` Web版の通知を送る係（Edge Function。公開は verify_jwt = false で、データベースが持つ合言葉で確かめる）。通知の鍵は最初に呼ばれたときに自分で作る。公開したら `select app.push_kick()` を1回流す。決まりのテストは `../supabase/tests/poke.sql` と `../supabase/tests/chat_push.sql`
- `../supabase/tests/security.mjs` 他人のデータが見えないかを確かめるテスト（使い方はファイルの先頭）。反応は `../supabase/tests/reaction.sql`、アカウントの削除・通報・使えない言葉は `../supabase/tests/safety.sql`、1対1の遠隔リンクは `../supabase/tests/remote.mjs`、グループは `../supabase/tests/groups.mjs`
- `src/config.ts` に書いてあるのは公開してよい鍵だけです。secret / service_role の鍵はリポジトリに入れないでください

## Web版を書き出し直す

`node scripts/export-web.mjs`（本物版とデモ版の両方。ルートの `index.html`・`demo/`・`assets/`・`_expo/`・`sw.js` が新しくなります）

Web版とデモを開いた人数は、書き出しのときに入れる短いスクリプトが数える（`app.visits`）。ブラウザごとのでたらめな番号だけを1日1回送り、名前やアカウントは送らない。見方は `supabase/migrations/20261230000000_visits.sql` の頭にある

## ファイル

- `App.tsx` 下のタブと画面の切り替え
- `src/screens/` 各画面（TodayScreen, LinkFlow, SkyScreen, CalendarScreen, MemoriesScreen, ChatScreen, ProfileScreen）
- `src/store.tsx` 画面が使うデータの形と見本データ版、`src/live/` 本物のサーバー版、`src/data.ts` 見本データ、`src/fx.ts` 振動と効果音（鳴らすところは `src/sound.ts`・`src/sound.web.ts`）、`src/theme.ts` 色
- `src/filmColor.ts` フィルムの色の式（Web版）。スマホアプリ版は同じ式を `src/filmShader.ts` でGPUに計算させる
- `src/flipVideo.ts` 裏返る動画。スマホアプリ版は `src/components/FlipMovieDom.tsx`（アプリの中の小さなブラウザ）で同じものを動かす
- `assets/sounds/` Linx の効果音（flip は Kenney「RPG Audio」の bookFlip1、neon-on は freesound.org/s/232446（mmaruska）の15秒あたりの高い音をけずったもの、どちらも CC0。ほかは計算で作った音）
