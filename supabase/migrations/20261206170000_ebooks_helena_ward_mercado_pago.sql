-- E-books PDF da série Helena Ward: catálogo, pedidos e direitos de acesso.
-- Compra e liberação são escritas apenas pelas Edge Functions (service_role).
-- O cliente só lê o que é seu. O bucket é privado e sem policy para anon/authenticated.

create table if not exists public.ebook_products (
  slug text primary key check (slug ~ '^[a-z0-9-]{3,60}$'),
  title text not null,
  price_cents integer not null check (price_cents between 100 and 100000),
  storage_path text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.ebook_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  product_slug text not null references public.ebook_products(slug),
  amount_cents integer not null check (amount_cents > 0),
  status text not null default 'pending' check (status in ('pending','approved','rejected','refunded')),
  mp_preference_id text,
  mp_payment_id text unique,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index if not exists ebook_orders_user_idx on public.ebook_orders(user_id, created_at desc);

create table if not exists public.ebook_entitlements (
  user_id uuid not null references auth.users(id) on delete cascade,
  product_slug text not null references public.ebook_products(slug),
  order_id uuid not null references public.ebook_orders(id),
  granted_at timestamptz not null default now(),
  primary key (user_id, product_slug)
);

alter table public.ebook_products enable row level security;
alter table public.ebook_orders enable row level security;
alter table public.ebook_entitlements enable row level security;

revoke all on table public.ebook_products, public.ebook_orders, public.ebook_entitlements from public, anon, authenticated;

-- Vitrine: só dados públicos, nunca o caminho do arquivo.
grant select (slug, title, price_cents, active) on public.ebook_products to anon, authenticated;
grant select on public.ebook_orders, public.ebook_entitlements to authenticated;
grant all on public.ebook_products, public.ebook_orders, public.ebook_entitlements to service_role;

drop policy if exists ebook_products_public_read on public.ebook_products;
create policy ebook_products_public_read on public.ebook_products
  for select to anon, authenticated using (active);

drop policy if exists ebook_orders_self_select on public.ebook_orders;
create policy ebook_orders_self_select on public.ebook_orders
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists ebook_entitlements_self_select on public.ebook_entitlements;
create policy ebook_entitlements_self_select on public.ebook_entitlements
  for select to authenticated using (user_id = (select auth.uid()));

insert into public.ebook_products (slug, title, price_cents, storage_path) values
  ('os-dias-de-outubro', 'Os Dias de Outubro (PDF)', 2589, 'helena-ward/os-dias-de-outubro.pdf'),
  ('fora-da-planta', 'Fora da Planta (PDF)', 3490, 'helena-ward/fora-da-planta.pdf')
on conflict (slug) do nothing;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ebooks', 'ebooks', false, 52428800, array['application/pdf'])
on conflict (id) do update set public = false;
