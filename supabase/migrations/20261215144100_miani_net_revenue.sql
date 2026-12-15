create or replace function public.miani_revenue_daily()
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare report jsonb;
begin
 if auth.uid() is null or public.is_arquivo_sombrio_admin() is not true then
   raise exception 'Acesso administrativo necessário' using errcode='42501';
 end if;
 with classified as (
   select book_slug as sku,
     case when book_slug='os-dias-de-outubro' and amount_cents=100
           and created_at=timestamptz '2026-12-15 01:59:44.27704+00' then 'trial'
          when status='approved' and mp_verified_at is not null and mp_order_id is not null then 'paid'
          when status in ('awaiting_payment','pending') then 'open'
          when status in ('cancelled','rejected') then 'closed'
          else 'review' end as kind,
     ((case when status='approved' then coalesce(mp_verified_at,created_at) else created_at end)
       at time zone 'America/Sao_Paulo')::date as day, amount_cents, s.net_cents, s.fee_cents
   from public.miani_pix_orders o left join public.miani_settlements s on s.order_id=o.id and s.gross_cents=o.amount_cents
 ), daily as (
   select day,sku,kind,count(*) as qty,
          sum(case when kind='paid' then amount_cents else 0 end) as cents,
          count(net_cents) as settled, coalesce(sum(net_cents),0) as net, coalesce(sum(fee_cents),0) as fees
   from classified group by day,sku,kind
 )
 select jsonb_build_object('today',(now() at time zone 'America/Sao_Paulo')::date,
 'asof',now(),'rows',coalesce(jsonb_agg(to_jsonb(daily) order by day,sku,kind),'[]'::jsonb))
 into report from daily;
 return report;
end $$;
revoke all on function public.miani_revenue_daily() from public,anon,authenticated;
grant execute on function public.miani_revenue_daily() to authenticated;
select cron.schedule('miani-fees-pix','*/5 * * * *','select public.miani_queue_fees()');