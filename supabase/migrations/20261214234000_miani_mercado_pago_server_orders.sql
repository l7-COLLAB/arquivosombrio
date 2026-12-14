alter table public.miani_pix_orders
 add column mp_order_id text unique,
 add column mp_verified_at timestamptz,
 alter column pix_key drop not null, alter column pix_recipient drop not null,
 drop constraint miani_pix_orders_check,
 add constraint miani_payment_evidence check (status in ('awaiting_payment','cancelled','rejected') or
 (mp_order_id is not null and mp_verified_at is not null));
alter table public.miani_digital_books drop constraint miani_digital_books_check,
 add constraint miani_sale_price check (not on_sale or price_cents is not null);
revoke insert(buyer_id, book_slug, amount_cents, pix_key, pix_recipient), update(pix_reference,status) on public.miani_pix_orders from authenticated;
drop policy miani_orders_owner_create on public.miani_pix_orders;
drop policy miani_orders_owner_submit on public.miani_pix_orders;
drop policy miani_orders_admin_review on public.miani_pix_orders;
grant select,insert,update on public.miani_pix_orders to service_role;
grant select on public.miani_digital_books to service_role;

create function public.miani_reserve_pix(p_user uuid,p_slug text,p_cents integer)
returns public.miani_pix_orders language plpgsql set search_path='' as $$
declare item public.miani_pix_orders;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,184));
 if not exists(select 1 from public.miani_digital_books where slug=p_slug and on_sale and price_cents=p_cents) then
  raise exception 'Oferta indisponível';
 end if;
 if exists(select 1 from public.miani_pix_orders where buyer_id=p_user and status in ('approved','awaiting_payment','pending')
 and (book_slug=p_slug or book_slug='combo-helena-ward' or p_slug='combo-helena-ward')
 and not (book_slug=p_slug and status='awaiting_payment')) then raise exception 'Compra existente'; end if;
 select * into item from public.miani_pix_orders where buyer_id=p_user and book_slug=p_slug and status='awaiting_payment';
 if not found then
  insert into public.miani_pix_orders(buyer_id,book_slug,amount_cents) values(p_user,p_slug,p_cents) returning * into item;
 end if;
 return item;
end $$;
revoke all on function public.miani_reserve_pix(uuid,text,integer) from public,anon,authenticated;
grant execute on function public.miani_reserve_pix(uuid,text,integer) to service_role;