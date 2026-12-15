create function public.miani_checkout_session(p_user uuid,p_session uuid) returns boolean
 language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.sessions s join auth.users u on u.id=s.user_id
 where s.id=p_session and s.user_id=p_user and (s.not_after is null or s.not_after>now())
 and u.email is not null and u.email_confirmed_at is not null and not u.is_anonymous
 and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()))
$$;
revoke all on function public.miani_checkout_session(uuid,uuid) from public,anon,authenticated;
grant execute on function public.miani_checkout_session(uuid,uuid) to service_role;
revoke execute on function public.miani_reserve_private_trial(uuid) from service_role;
revoke select (pix_key,pix_recipient) on public.miani_digital_books from anon;
