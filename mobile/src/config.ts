/**
 * サーバー（Supabase）の場所と、公開してよいほうの鍵（publishable key）。
 * 見本データで動かしたいときは、EXPO_PUBLIC_SUPABASE_URL= （空）を付けて起動する。秘密の鍵（secret / service_role）はここに絶対に書かない。
 */
export const SERVER_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'https://xmcsadrgyidkvqufulcc.supabase.co';
export const SERVER_KEY = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_BDgKUzmDkmpsYfVhcnn_nA_BU0dcTeK';

/** 招待URLとQRコードの行き先（Web版） */
export const WEB_URL = 'https://1117kosei.github.io/linx/';
