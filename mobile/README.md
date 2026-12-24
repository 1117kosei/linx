# Linx スマホアプリ（React Native / Expo）

iPhone と Android の両方で動く Linx のアプリ版です。今はサーバーがないので、友達や投稿はダミーデータです（アプリを閉じると元に戻ります）。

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

- きょう: 誕生日の人の丸アイコン、今日の投稿。右の丸を下に引っ張って離すとハート/星を送れる（タップで切り替え、1人1個、自分のをタップで取り消し）
- ＋（離れた2つの輪）: リンクして撮る。振る → 見つかる（何人でも）→ 輪がカチッとはまって振動＋チャイム → 3・2・1 で撮る → タイトル（任意）→ 投稿
  - 相手探しはまだサーバーがないので、ダミーの友達が見つかります（実機は振ると反応、シミュレーターは「振ったことにする」ボタン）
- Sky: リンクの記録を星座で表示。星をタップでその人との思い出
- カレンダー（Sky の右上）: 誕生日と記念日だけ。記念日の追加
- チャット: 1対1とグループ（右上の「グループを作る」、自分も入れて8人まで）。右上の電話から遠隔リンク（グループは、会って1回でもリンクした人を呼んで全員で同時に撮る。グループごとに1日1回）。電話と相手側の写真はまだダミー
- プロフィール: かんたん版

## ファイル

- `App.tsx` 下のタブと画面の切り替え
- `src/screens/` 各画面（TodayScreen, LinkFlow, SkyScreen, CalendarScreen, MemoriesScreen, ChatScreen, ProfileScreen）
- `src/data.ts` ダミーデータ、`src/store.tsx` データの置き場所、`src/fx.ts` 振動とチャイム、`src/theme.ts` 色
- `assets/sounds/` Linx のチャイム
