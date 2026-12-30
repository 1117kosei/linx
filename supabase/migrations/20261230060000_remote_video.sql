-- 遠隔リンク中の映像と声。映像と声そのものはスマホどうしで直接やりとりし、サーバーは最初の「つなぎ方の合図」を渡すだけ。20261230040000_groups.sql のあとに流す。

-- つなぎ方の合図を、同じ遠隔リンクにいる相手のスマホだけに届ける
create function public.link_signal(p_to uuid, p_data jsonb) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := auth.uid(); s uuid;
begin
  select m.session_id into s from app.link_members m where m.user_id = me;
  if s is null or p_to is null or p_to = me
    or not exists (select 1 from app.link_members where session_id = s and user_id = p_to)
    or not exists (select 1 from app.remote_calls where session_id = s) then raise exception 'not_linked'; end if;
  if p_data is null or pg_column_size(p_data) > 32768 then raise exception 'bad_signal'; end if;
  perform realtime.send(jsonb_build_object('from', me, 'session', s, 'data', p_data), 'rtc', 'u:' || p_to, true);
end $$;
revoke all on function public.link_signal(uuid, jsonb) from public, anon;
grant execute on function public.link_signal(uuid, jsonb) to authenticated;
