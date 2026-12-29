-- Web版とデモを開いた人数を、1日ごとに数える。who はスマホ（ブラウザ）ごとにアプリが作るでたらめな番号で、名前・アカウント・場所とは結びつけない。
-- 見られるのは管理画面からだけ:
--   select day, count(*) filter (where site = 'web') web, count(*) filter (where site = 'demo') demo from app.visits group by day order by day desc;
--   select site, count(distinct who) from app.visits group by site;
create table app.visits (
  day date not null default app.today(),
  site text not null check (site in ('web', 'demo')),
  who uuid not null,
  primary key (day, site, who)
);
alter table app.visits enable row level security;
revoke all on app.visits from public, anon, authenticated;

-- ログインしていない人も呼べるので、いたずらでいっぱいにされないよう1日5000件で止める
create function public.count_visit(p_site text, p_who uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from app.visits where day = app.today()) >= 5000 then return; end if;
  insert into app.visits (site, who) values (p_site, p_who) on conflict do nothing;
end $$;
revoke all on function public.count_visit(text, uuid) from public;
grant execute on function public.count_visit(text, uuid) to anon, authenticated;
