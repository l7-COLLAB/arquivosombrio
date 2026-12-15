create table public.miani_support (
 id uuid primary key default gen_random_uuid(),
 buyer uuid not null references auth.users on delete cascade,
 order_id uuid references public.miani_pix_orders on delete set null,
 topic text not null check(topic in ('Arrependimento','Reembolso','Acesso','Pagamento','Conta','Outro')),
 message text not null check(length(message)<=2000),
 created_at timestamptz not null default now(),
 response text check(length(response) between 1 and 3000),
 answered_at timestamptz,
 notified_at timestamptz
);
create index miani_support_buyer on public.miani_support(buyer,created_at desc);
alter table public.miani_support enable row level security;
revoke all on public.miani_support from public,anon,authenticated;
grant select on public.miani_support to authenticated;
grant select,update(notified_at) on public.miani_support to service_role;
create policy miani_support_read on public.miani_support for select to authenticated using(buyer=(select auth.uid()) or (select public.is_arquivo_sombrio_admin()));
create function public.miani_request(p_order uuid,p_topic text,p_message text)
returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); ticket uuid;
begin
 if u is null or coalesce(auth.jwt()->>'is_anonymous','false')<>'false' then raise exception 'Login necessário'; end if;
 if p_order is not null and not exists(select 1 from public.miani_pix_orders where id=p_order and buyer_id=u) then raise exception 'Pedido não localizado'; end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,198));
 select id into ticket from public.miani_support where buyer=u and order_id is not distinct from p_order and topic=p_topic and message=trim(p_message) and answered_at is null limit 1;
 if found then return ticket; end if;
 if (select count(*) from public.miani_support where buyer=u and created_at>now()-interval '1 hour')>=12 then raise exception 'Use o contato por e-mail';end if;
 insert into public.miani_support(buyer,order_id,topic,message) values(u,p_order,p_topic,trim(p_message)) returning id into ticket;
 return ticket;
end $$;
create function public.miani_respond(p_ticket uuid,p_message text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.is_arquivo_sombrio_admin() then raise exception 'Acesso restrito';end if;
 if nullif(trim(p_message),'') is null then raise exception 'Resposta obrigatória';end if;
 update public.miani_support set response=trim(p_message),answered_at=now() where id=p_ticket and answered_at is null;
 return found;
end $$;
revoke all on function public.miani_request(uuid,text,text),public.miani_respond(uuid,text) from public,anon;
grant execute on function public.miani_request(uuid,text,text),public.miani_respond(uuid,text) to authenticated;
create table public.miani_supplier(
 singleton boolean primary key default true check(singleton),
 seller text not null check(length(trim(seller)) between 3 and 160),
 registration text not null check(length(trim(registration)) between 1 and 50),
 address text not null check(length(trim(address)) between 10 and 300)
);
alter table public.miani_supplier enable row level security;
revoke all on public.miani_supplier from public,anon,authenticated;
grant select on public.miani_supplier to anon,authenticated;
grant insert,update,delete on public.miani_supplier to authenticated;
create policy supplier_public on public.miani_supplier for select using(true);
create policy seller_manage on public.miani_supplier for all to authenticated using((select public.is_arquivo_sombrio_admin())) with check((select public.is_arquivo_sombrio_admin()));
alter table public.miani_pix_orders add column terms_version text;
