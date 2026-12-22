# ホーム画面デザイン案（比較用）

本番のコード（ルートの `index.html` と `mobile/`）とは独立したページです。データはダミーで、サーバーも使いません。

- `index.html` 案を並べて触れるページ（Cは候補から外したので載せていない）
- `m.html` 9-1 大きな数字 / `n.html` 9-2 いっぱいの数字 / `o.html` 9-3 小さめの日付（日付が主役。撮ると自分の写真が数字に入る。共通の動きは `date.js` / `date.css`）
- `k.html` 7 写真だけ / `l.html` 8 題名だけ（下書き）
- `h.html` 4 輪 / `i.html` 5 糸 / `j.html` 6 重なり（シンプルにけずった案）
- `e.html` 1 鎖 / `f.html` 2 ひとふで / `g.html` 3 割印（オリジナル感を強めた案）
- `a.html` Minimal / `b.html` Social / `c.html` Premium / `d.html` Modern
- `core.js` 共通の中身とふるまい（`mobile/src/data.ts` のダミーデータと同じ内容。日付は 12.22 に固定）
- `screens/` iPhone サイズ（393×852、3倍）で撮った画面

見るとき: このフォルダで `python3 -m http.server 8000` を動かし、http://localhost:8000 を開く。
