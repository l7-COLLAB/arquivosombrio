create table public.miani_digital_books (
  slug text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null,
  on_sale boolean not null default false,
  price_cents integer check (price_cents > 0),
  pix_key uuid,
  pix_recipient text check (length(trim(pix_recipient)) between 3 and 100),
  check (not on_sale or (price_cents is not null and pix_key is not null and pix_recipient is not null))
);

insert into public.miani_digital_books (slug, title) values
  ('os-dias-de-outubro', 'Os Dias de Outubro'),
  ('fora-da-planta', 'Fora da Planta');

create table public.miani_pix_orders (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references auth.users(id) on delete cascade,
  book_slug text not null references public.miani_digital_books(slug),
  amount_cents integer not null check (amount_cents > 0),
  pix_key uuid not null,
  pix_recipient text not null,
  pix_reference text check (pix_reference ~ '^E[0-9]{16}[A-Za-z0-9]{15}$'),
  status text not null default 'awaiting_payment'
    check (status in ('awaiting_payment', 'pending', 'approved', 'rejected', 'cancelled')),
  created_at timestamptz not null default now(),
  check (status in ('awaiting_payment', 'cancelled') or pix_reference is not null)
);

create unique index miani_orders_active_buyer_book
  on public.miani_pix_orders (buyer_id, book_slug)
  where status in ('awaiting_payment', 'pending', 'approved');
create unique index miani_orders_active_reference
  on public.miani_pix_orders (pix_reference)
  where status in ('pending', 'approved');
create index miani_orders_buyer on public.miani_pix_orders (buyer_id);

alter table public.miani_digital_books enable row level security;
alter table public.miani_pix_orders enable row level security;
revoke all on public.miani_digital_books, public.miani_pix_orders from public, anon, authenticated;
grant select (slug, title, on_sale, price_cents, pix_key, pix_recipient) on public.miani_digital_books to anon, authenticated;
grant update (on_sale, price_cents, pix_key, pix_recipient) on public.miani_digital_books to authenticated;
grant select on public.miani_pix_orders to authenticated;
grant insert (buyer_id, book_slug, amount_cents, pix_key, pix_recipient) on public.miani_pix_orders to authenticated;
grant update (pix_reference, status) on public.miani_pix_orders to authenticated;

create policy miani_books_public_sale on public.miani_digital_books for select to anon, authenticated
  using (on_sale);
create policy miani_books_admin_select on public.miani_digital_books for select to authenticated
  using ((select public.is_arquivo_sombrio_admin()));
create policy miani_books_admin_update on public.miani_digital_books for update to authenticated
  using ((select public.is_arquivo_sombrio_admin()))
  with check ((select public.is_arquivo_sombrio_admin()));

create policy miani_orders_owner_read on public.miani_pix_orders for select to authenticated
  using ((select auth.uid()) = buyer_id);
create policy miani_orders_admin_read on public.miani_pix_orders for select to authenticated
  using ((select public.is_arquivo_sombrio_admin()));
create policy miani_orders_owner_create on public.miani_pix_orders for insert to authenticated
  with check (
    (select auth.uid()) = buyer_id
    and (select auth.jwt()->>'is_anonymous') is distinct from 'true'
    and status = 'awaiting_payment'
    and pix_reference is null
    and exists (
      select 1 from public.miani_digital_books offer
      where offer.slug = book_slug and offer.on_sale and offer.price_cents = amount_cents
        and offer.pix_key = miani_pix_orders.pix_key and offer.pix_recipient = miani_pix_orders.pix_recipient
    )
  );
create policy miani_orders_owner_submit on public.miani_pix_orders for update to authenticated
  using ((select auth.uid()) = buyer_id and status = 'awaiting_payment')
  with check (
    (select auth.uid()) = buyer_id
    and ((status = 'pending' and pix_reference is not null)
      or (status = 'cancelled' and pix_reference is null))
  );
create policy miani_orders_admin_review on public.miani_pix_orders for update to authenticated
  using ((select public.is_arquivo_sombrio_admin()) and status = 'pending')
  with check ((select public.is_arquivo_sombrio_admin()) and status in ('approved', 'rejected'));

create function public.miani_guard_order_reference() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status = 'pending' and new.pix_reference is distinct from old.pix_reference then
    raise exception 'O identificador informado deve ser preservado';
  end if;
  return new;
end;
$$;
revoke all on function public.miani_guard_order_reference() from public, anon, authenticated;
create trigger miani_guard_order_reference before update of pix_reference on public.miani_pix_orders
  for each row execute function public.miani_guard_order_reference();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('miani-edicoes-digitais', 'miani-edicoes-digitais', false, 20971520, array['application/pdf']);

create policy miani_pdf_admin_select on storage.objects for select to authenticated
  using (bucket_id = 'miani-edicoes-digitais' and (select public.is_arquivo_sombrio_admin()));
create policy miani_pdf_admin_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'miani-edicoes-digitais' and (select public.is_arquivo_sombrio_admin())
    and name in ('os-dias-de-outubro.pdf', 'fora-da-planta.pdf'));
create policy miani_pdf_admin_update on storage.objects for update to authenticated
  using (bucket_id = 'miani-edicoes-digitais' and (select public.is_arquivo_sombrio_admin()))
  with check (bucket_id = 'miani-edicoes-digitais' and (select public.is_arquivo_sombrio_admin())
    and name in ('os-dias-de-outubro.pdf', 'fora-da-planta.pdf'));
create policy miani_pdf_buyer_select on storage.objects for select to authenticated
  using (
    bucket_id = 'miani-edicoes-digitais' and exists (
      select 1 from public.miani_pix_orders sale
      where sale.buyer_id = (select auth.uid()) and sale.status = 'approved'
        and storage.objects.name = sale.book_slug || '.pdf'
    )
  );

create function public.miani_guard_digital_offer() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.on_sale and not exists (
    select 1 from storage.objects
    where bucket_id = 'miani-edicoes-digitais' and name = new.slug || '.pdf'
  ) then
    raise exception 'Envie o PDF integral antes de disponibilizar a venda';
  end if;
  return new;
end;
$$;
revoke all on function public.miani_guard_digital_offer() from public, anon, authenticated;
create trigger miani_guard_digital_offer before update on public.miani_digital_books
  for each row execute function public.miani_guard_digital_offer();
