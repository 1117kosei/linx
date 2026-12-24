# Linx

友達と誕生日・記念日・「今日」を共有するカレンダーアプリです（ホーム画面に追加できるPWA）。

- https://1117kosei.github.io/linx/
- デモ版（見本データ、登録なし・保存なし）: https://1117kosei.github.io/linx/demo/
- アカウントを作ると、友達とつながって、リンクして撮った写真やチャットを共有できます。サーバーは Supabase（`supabase/`）。

## Web版の中身（2026-12-22〜）
- ルートの `index.html`・`assets/`・`_expo/` は、`mobile/`（Expo）の Web 書き出しを1ファイルにまとめたもの。アプリ版と同じ見た目・動きです。
- 前のWeb版（HTML1枚で作ったプロトタイプ）は `v1/` にあります: https://1117kosei.github.io/linx/v1/
