import { createContext, useContext } from 'react';

export type Tab = 'today' | 'chat' | 'me';
export type Page = { kind: 'calendar' } | { kind: 'memories'; id: string } | { kind: 'chat'; id: string } | { kind: 'pickMembers'; addTo?: string } | { kind: 'annivs' } | { kind: 'friends' } | { kind: 'addFriend' } | { kind: 'notifs' } | { kind: 'profile'; id: string } | { kind: 'editProfile' } | { kind: 'remote'; id: string } | { kind: 'near' } | /** 寄せ書きを書く */ { kind: 'wish'; id: string } | /** 誕生日に、もらった写真を今日にのせる */ { kind: 'album' };

export type Nav = { tab: Tab; setTab: (t: Tab) => void; open: (p: Page) => void; back: () => void; openLink: (code?: string) => void;
  /** 遠隔リンク（本物のサーバーのとき）。call があれば、かかってきた呼び出しに出る。group なら id はグループの id */
  openRemote: (id: string, call?: string, group?: boolean) => void };
export const NavCtx = createContext<Nav | null>(null);
export const useNav = () => {
  const n = useContext(NavCtx);
  if (!n) throw new Error('NavCtx がありません');
  return n;
};
