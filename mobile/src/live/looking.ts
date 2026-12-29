import { useEffect } from 'react';
import { AppState } from 'react-native';
import { clearChat } from './push';
import { call, LIVE } from './supabase';

/** チャットを見ている間、サーバーに知らせる。見ているチャットのメッセージは通知しない（supabase/migrations の chat_look） */
export function useLooking(id: string) {
  useEffect(() => {
    if (!LIVE) return;
    const tell = (room: string | null) => { call('chat_look', { p_room: room }).catch(() => {}); };
    const look = () => { tell(id); clearChat(id).catch(() => {}); };
    if (AppState.currentState === 'active') look();
    const t = setInterval(() => { if (AppState.currentState === 'active') tell(id); }, 20e3);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') look(); else tell(null); });
    return () => { clearInterval(t); sub.remove(); tell(null); };
  }, [id]);
}
