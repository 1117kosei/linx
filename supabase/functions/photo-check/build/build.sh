#!/bin/sh
# eye.js と eye.bin（重み）を作り直す。使い方: sh supabase/functions/photo-check/build/build.sh
set -e
here=$(cd "$(dirname "$0")" && pwd)
tmp=$(mktemp -d)
cp "$here/eye.src.mjs" "$tmp/"
cd "$tmp"
npm init -y >/dev/null
npm i -s --legacy-peer-deps esbuild@0.28 @tensorflow/tfjs-core@4.22.0 @tensorflow/tfjs-converter@4.22.0 @tensorflow/tfjs-backend-wasm@4.22.0 @tensorflow/tfjs-backend-cpu@4.22.0 @jsquash/jpeg@1.6.0 nsfwjs@4.3.0
npx esbuild eye.src.mjs --bundle --format=esm --platform=browser --minify --legal-comments=eof --define:process=undefined \
  --alias:nsfw-model=./node_modules/nsfwjs/dist/models/mobilenet_v2_mid/model.min.js \
  --loader:.wasm=dataurl --outfile="$here/../eye.js"
node -e '
const fs = require("fs"), dir = "node_modules/nsfwjs/dist/models/mobilenet_v2_mid/";
// ファイルの中でいちばん長い文字列が、重みの base64
const read = (n) => Buffer.from(fs.readFileSync(`${dir}group1-shard${n}of2.min.js`, "utf8").split(/["\x27`]/).reduce((a, b) => (b.length > a.length ? b : a)), "base64");
const bin = Buffer.concat([read(1), read(2)]);
fs.writeFileSync(process.argv[1], bin);
console.log("eye.bin の sha256（index.ts の SUM と同じか確かめる）:", require("crypto").createHash("sha256").update(bin).digest("hex"));
' "$here/../eye.bin"
rm -rf "$tmp"
