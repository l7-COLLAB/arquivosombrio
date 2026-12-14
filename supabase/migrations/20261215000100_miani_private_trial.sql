create table public.miani_private_trial (
  buyer_id uuid primary key references auth.users(id) on delete cascade,
  expires_at timestamptz not null
);
alter table public.miani_private_trial enable row level security;
revoke all on public.miani_private_trial from public,anon,authenticated;
grant select on public.miani_private_trial to authenticated;
create policy miani_trial_owner on public.miani_private_trial for select to authenticated using (
 buyer_id=(select auth.uid()) and (select public.is_arquivo_sombrio_admin()) and expires_at>now()
);
create function public.miani_reserve_private_trial(p_user uuid)
returns public.miani_pix_orders language plpgsql security definer set search_path='' as $$
declare item public.miani_pix_orders;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,184));
 if not exists(select 1 from public.miani_private_trial t join auth.users u on u.id=t.buyer_id
 where t.buyer_id=p_user and t.expires_at>now() and u.raw_app_meta_data->>'role'='admin'
 and u.email_confirmed_at is not null and not u.is_anonymous)
 then raise exception 'Oferta indisponível'; end if;
 if exists(select from public.miani_pix_orders where buyer_id=p_user
 and book_slug in ('os-dias-de-outubro','combo-helena-ward')
 and (status in ('approved','pending') or (status='awaiting_payment' and (amount_cents<>100 or book_slug<>'os-dias-de-outubro'))))
 then raise exception 'Compra existente'; end if;
 select * into item from public.miani_pix_orders where buyer_id=p_user and book_slug='os-dias-de-outubro' and amount_cents=100 and status='awaiting_payment';
 if not found then
  insert into public.miani_pix_orders(buyer_id,book_slug,amount_cents)
  values(p_user,'os-dias-de-outubro',100) returning * into item;
 end if;
 return item;
end $$;
revoke all on function public.miani_reserve_private_trial(uuid) from public,anon,authenticated;
grant execute on function public.miani_reserve_private_trial(uuid) to service_role;