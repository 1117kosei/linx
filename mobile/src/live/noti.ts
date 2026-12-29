import { isRunningInExpoGo } from 'expo';
import { LIVE } from './supabase';

/** スマホの通知の部品（アプリ版だけ）。近くにいる友達（near.ts）と、つつく・チャット（push.ts）が使う */
// Expo Go では通知の部品が動かないことがあるので、使うときにだけ読みこむ
type Noti = typeof import('expo-notifications');
export const noti = (): Noti | null => (LIVE && !isRunningInExpoGo() ? (require('expo-notifications') as Noti) : null);
noti()?.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

/** kinds の通知を押したら f を呼ぶ（閉じていたアプリが通知から開いたときも） */
export function onTap(kinds: ('near' | 'poke' | 'chat')[], f: (friendId: string) => void): () => void {
  const N = noti();
  if (!N) return () => {};
  const go = (r: { notification: { request: { content: { data?: Record<string, unknown> } } } } | null) => {
    const d = r?.notification.request.content.data;
    if (!kinds.some((k) => k === d?.kind) || typeof d?.id !== 'string') return;
    N.clearLastNotificationResponse();
    f(d.id);
  };
  go(N.getLastNotificationResponse());
  const sub = N.addNotificationResponseReceivedListener(go);
  return () => sub.remove();
}
