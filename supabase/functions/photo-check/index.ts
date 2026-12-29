// よくない写真（はだかなど性的なもの）を自動で見つける係。写真は外のサービスに送らず、この中だけで見分ける。
// 呼び方は2つ:
//  1) アプリが写真を置いたあとに、ログインの印つきで { names } を送る → 自分の写真だけを見て、[{ name, ok }] を返す
//  2) データベース（app.photo_kick）が合言葉つきで呼ぶ → まだ見ていない写真を見る（アプリが 1 をしなかったとき・失敗したとき）
// 公開は verify_jwt = false（2 はログインの印を持たないため）。1 の印は photo_ask を呼ぶときに確かめられる。
// 出すときは eye.js が大きいので、1行の「export * from 'https://raw.githubusercontent.com/1117kosei/linx/<コミット>/supabase/functions/photo-check/eye.js'」に置きかえて送る
import { open } from './eye.js';

// これ以上「性的」らしければ止める。水着や下着が多めのふつうの写真571枚で、止まったのは4枚（すべて下着や水着に近いもの）
const STOP = 0.8;
const SUM = 'fee38f0bcbad1a223b8301c014bbf78984365aef5ab08fc3289ed4229ab67f0e';
// 重みは、最初の1回だけここから取って、自分の置き場所（check バケット）にしまう
const FROM = 'https://raw.githubusercontent.com/1117kosei/linx/main/supabase/functions/photo-check/eye.bin';

const URL_ = Deno.env.get('SUPABASE_URL')!;
const secrets = Deno.env.get('SUPABASE_SECRET_KEYS');
const KEY: string = (secrets && JSON.parse(secrets).default) || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
// 前からある形の鍵（JWT）は Authorization にも入れる。新しい形の鍵（sb_secret_）は apikey だけ
const admin: Record<string, string> = { apikey: KEY, ...(KEY.startsWith('sb_') ? {} : { Authorization: `Bearer ${KEY}` }) };
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info, x-supabase-api-version', 'Access-Control-Allow-Methods': 'POST' };

async function rpc<T>(fn: string, args: Record<string, unknown>, headers = admin): Promise<T> {
  const r = await fetch(`${URL_}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(`${fn} ${r.status}`);
  const text = await r.text();
  return (text ? JSON.parse(text) : null) as T;
}
const file = (path: string, init?: RequestInit) => fetch(`${URL_}/storage/v1/object/${path}`, { ...init, headers: { ...admin, ...init?.headers } });

async function weights(): Promise<ArrayBuffer> {
  const good = async (r: Response) => {
    if (!r.ok) { await r.body?.cancel(); return null; }
    const b = await r.arrayBuffer();
    const sum = [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map((x) => x.toString(16).padStart(2, '0')).join('');
    return sum === SUM ? b : null;
  };
  const name = `check/eye-${SUM.slice(0, 8)}.bin`;
  const mine = await good(await file(name));
  if (mine) return mine;
  const got = await good(await fetch(FROM));
  if (!got) throw new Error('重みを取れませんでした');
  const put = await file(name, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'x-upsert': 'true' }, body: got });
  if (!put.ok) console.error('重みをしまえませんでした', put.status);
  await put.body?.cancel();
  return got;
}
let eye: Promise<(jpeg: ArrayBuffer) => Promise<{ porn: number; hentai: number }>> | undefined;

/** 1枚見て、結果を残す。よくなければファイルも消す */
async function judge(name: string): Promise<boolean> {
  const r = await file(`photos/${name}`);
  if (!r.ok) throw new Error(`写真を開けませんでした ${r.status}`);
  const jpeg = await r.arrayBuffer();
  const look = await (eye ??= weights().then(open).catch((e) => { eye = undefined; throw e; }));
  const s = await look(jpeg);
  const score = s.porn + s.hentai, ok = score < STOP;
  const drop = await rpc<string[]>('photo_judge', { p_name: name, p_ok: ok, p_score: Math.round(score * 1000) / 1000 });
  if (drop.length) {
    const d = await file('photos', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prefixes: drop }) });
    if (!d.ok) console.error('止めた写真を消せませんでした', d.status);
    await d.body?.cancel();
  }
  return ok;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  const p_hook = req.headers.get('x-linx-hook'), auth = req.headers.get('authorization');
  if (p_hook) {
    const due = await rpc<string[] | null>('photo_due', { p_hook });
    if (!due) return new Response(null, { status: 403 });
    let done = 0;
    for (const name of due) {
      try { await judge(name); done++; } catch (e) { console.error((e as Error).message); }
    }
    return Response.json({ done });
  }
  if (req.method !== 'POST' || !auth) return new Response(null, { status: 403, headers: CORS });
  let asked: { name: string; ok: boolean | null }[];
  try {
    const { names } = await req.json();
    asked = await rpc('photo_ask', { p_names: names }, { apikey: KEY, Authorization: auth });
  } catch {
    return new Response(null, { status: 403, headers: CORS });
  }
  try {
    for (const a of asked) a.ok ??= await judge(a.name);
    return Response.json(asked, { headers: CORS });
  } catch (e) {
    console.error((e as Error).message);
    return new Response(null, { status: 500, headers: CORS });
  }
});
