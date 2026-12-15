-- Receipts are independent of checkout, book grants and webhook delivery.
create table public.miani_settlements (
 order_id uuid primary key references public.miani_pix_orders(id) on delete cascade,
 gross_cents int not null check(gross_cents>0),
 net_cents int check(net_cents between 0 and gross_cents),
 fee_cents int check(fee_cents between 0 and gross_cents),
 payment_id text unique,
 checked_at timestamptz,
 result text not null default 'pending',
 check((net_cents is null and fee_cents is null and payment_id is null) or
 (net_cents is not null and fee_cents is not null and payment_id is not null and checked_at is not null and net_cents+fee_cents=gross_cents))
);
alter table public.miani_settlements enable row level security;
revoke all on public.miani_settlements from public,anon,authenticated;
grant select(order_id,gross_cents,net_cents,fee_cents) on public.miani_settlements to authenticated;
create policy miani_finance_admin on public.miani_settlements for select to authenticated using ((select public.is_arquivo_sombrio_admin()));
grant select,insert,update on public.miani_settlements to service_role;
create table public.miani_fee_jobs (
 digest text primary key, created_at timestamptz not null default now(), ids uuid[] not null
);
alter table public.miani_fee_jobs enable row level security;
revoke all on public.miani_fee_jobs from public,anon,authenticated;
grant select,delete on public.miani_fee_jobs to service_role;
create function public.miani_queue_fees() returns bigint language plpgsql security invoker set search_path='' as $$
declare token text:=gen_random_uuid()::text; batch uuid[]; request_id bigint;
begin
 if not pg_try_advisory_xact_lock(66420081) then return null; end if;
 delete from public.miani_fee_jobs where created_at<now()-interval '2 minutes';
 if exists(select 1 from public.miani_fee_jobs) then return null; end if;
 select array(select o.id from public.miani_pix_orders o left join public.miani_settlements s on s.order_id=o.id
 where o.status='approved' and o.mp_order_id is not null and o.mp_verified_at is not null
 and s.net_cents is null and (s.checked_at is null or s.checked_at < now() -
 case when o.mp_verified_at>now()-interval '1 hour' then interval '4 minutes'
 when o.mp_verified_at>now()-interval '2 days' then interval '1 hour' else interval '1 day' end)
 order by s.checked_at nulls first,o.mp_verified_at limit 8) into batch;
 if cardinality(batch)=0 then return null;end if;
 insert into public.miani_fee_jobs(digest,ids) values(encode(sha256(convert_to(token,'UTF8')),'hex'),batch);
 select net.http_post(url:='https://iuhotznurbyujzbyhizf.supabase.co/functions/v1/miani-fees',
 headers:=jsonb_build_object('Content-Type','application/json','x-job',token),body:='{}'::jsonb,timeout_milliseconds:=45000) into request_id;
 return request_id;
end $$;
revoke all on function public.miani_queue_fees() from public,anon,authenticated;