// 通知を送る係。データベース（app.push_kick）が合言葉つきで呼ぶと、たまっている通知を受け取って、友達のスマホへ送る。
// 外から呼ばれても、合言葉がなければ何もしない。公開は verify_jwt = false（呼ぶのはデータベースだけで、ログインの印を持たないため）
import webpush from 'npm:web-push@3.6.7';

type Sub = { endpoint: string; keys: { p256dh: string; auth: string } };
type Take = { setup?: true; public: string; private: string; jobs: { subs: Sub[]; msg: unknown }[] } | null;

const URL_ = Deno.env.get('SUPABASE_URL')!;
const secrets = Deno.env.get('SUPABASE_SECRET_KEYS');
const KEY: string = (secrets && JSON.parse(secrets).default) || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', apikey: KEY };
  // 前からある形の鍵（JWT）は Authorization にも入れる。新しい形の鍵（sb_secret_）は apikey だけ
  if (!KEY.startsWith('sb_')) headers.Authorization = `Bearer ${KEY}`;
  const r = await fetch(`${URL_}/rest/v1/rpc/${fn}`, { method: 'POST', headers, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(`${fn} ${r.status}`);
  const text = await r.text();
  return (text ? JSON.parse(text) : null) as T;
}

Deno.serve(async (req) => {
  const p_hook = req.headers.get('x-linx-hook');
  if (!p_hook) return new Response(null, { status: 403 });
  let t = await rpc<Take>('push_take', { p_hook });
  if (!t) return new Response(null, { status: 403 });
  if (t.setup) {
    const k = webpush.generateVAPIDKeys();
    await rpc('push_setup', { p_hook, p_public: k.publicKey, p_private: k.privateKey });
    t = (await rpc<Take>('push_take', { p_hook }))!;
  }
  const { jobs } = t!;
  const vapidDetails = { subject: 'https://1117kosei.github.io/linx/', publicKey: t!.public, privateKey: t!.private };
  const gone: string[] = [];
  let sent = 0;
  await Promise.all(jobs.flatMap(({ subs, msg }) => subs.map(async (s) => {
    try {
      const d = webpush.generateRequestDetails(s, JSON.stringify(msg), { vapidDetails, TTL: 6 * 3600, urgency: 'high' });
      const r = await fetch(d.endpoint, { method: 'POST', headers: d.headers as Record<string, string>, body: d.body as BodyInit });
      await r.body?.cancel();
      if (r.ok) sent++;
      else if (r.status === 404 || r.status === 410) gone.push(s.endpoint);
      else console.error('通知を送れませんでした', new URL(s.endpoint).host, r.status);
    } catch (e) {
      console.error('通知を送れませんでした', (e as Error).message);
    }
  })));
  if (gone.length) await rpc('push_gone', { p_hook, p_endpoints: gone });
  return Response.json({ sent });
});
