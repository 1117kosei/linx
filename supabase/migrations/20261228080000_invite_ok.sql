-- 招待URL（QRコードも同じURL）から来た人は、すぐ友達にせず友達申請にする。相手がOKしたら友達になる。
-- 会ってリンクして撮ったときは、これまでどおり承認なしで友達になる（link_post の befriend）。
create or replace function public.accept_invite(p_invite text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.need_me(); other uuid;
begin
  select id into other from app.profiles where invite = p_invite;
  if other is null or other = me or app.blocked(other, me) then raise exception 'bad_invite'; end if;
  perform public.request_friend(other);
  return other;
end $$;
