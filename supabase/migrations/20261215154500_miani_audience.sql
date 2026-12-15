create schema if not exists miani_metrics;
revoke all on schema miani_metrics from public,anon,authenticated;
create table miani_metrics.events (
 sid uuid not null, stage text not null, sku text not null,
 at_time timestamptz not null default now(), order_id uuid unique references public.miani_pix_orders(id) on delete cascade,
 check(stage in ('catalog','store','preview','issued','start'))
);
create unique index miani_event_distinct on miani_metrics.events(sid,stage,sku) where stage<>'issued';
create index miani_events_time on miani_metrics.events(at_time);
create table miani_metrics.days (
 reader uuid references auth.users(id) on delete cascade, sku text, day date,
 section_no int not null, pct numeric not null, finished boolean not null,
 primary key(reader,sku,day)
);
create index miani_days_date on miani_metrics.days(day);
alter table miani_metrics.events enable row level security;
alter table miani_metrics.days enable row level security;
revoke all on all tables in schema miani_metrics from public,anon,authenticated;

create function public.miani_measure(p_sid uuid,p_stage text,p_sku text) returns void
language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); ref uuid; localday date:=(now() at time zone 'America/Sao_Paulo')::date;
begin
 if p_sid is null or p_stage is null or p_sku is null then return;end if;
 if p_stage in ('catalog','store') and p_sku='' then
   insert into miani_metrics.events(sid,stage,sku) values(p_sid,p_stage,'') on conflict do nothing;
   return;
 end if;
 if p_sku not in ('os-dias-de-outubro','fora-da-planta','combo-helena-ward') then return;end if;
 if p_stage='preview' and p_sku<>'combo-helena-ward' then
   insert into miani_metrics.events(sid,stage,sku) values(p_sid,p_stage,p_sku) on conflict do nothing;
   return;
 end if;
 if u is null or coalesce(auth.jwt()->>'is_anonymous','false')<>'false' then return;end if;
 if p_stage='reading' then
   insert into miani_metrics.days as d(reader,sku,day,section_no,pct,finished)
   select u,p_sku,localday,p.section_no,
     least(100,greatest(0,100.0*(p.section_no-1+p.position)/nullif(b.n,0))),
     p.section_no=b.n and p.position>=0.95
   from public.miani_progress p
   cross join (select count(*) n from public.miani_reader_sections where book_slug=p_sku) b
   where p.owner_id=u and p.book_slug=p_sku and p.updated_at>now()-interval '2 minutes'
   and exists(select 1 from public.miani_pix_orders o where o.buyer_id=u and o.status='approved'
     and o.book_slug in(p_sku,'combo-helena-ward') and not (o.amount_cents=100 and o.created_at=timestamptz '2026-12-15 01:59:44.27704+00'))
   on conflict(reader,sku,day) do update set section_no=excluded.section_no,pct=greatest(d.pct,excluded.pct),finished=d.finished or excluded.finished;
   return;
 end if;
 if p_stage='issued' then
   select o.id into ref from public.miani_pix_orders o where o.buyer_id=u and o.book_slug=p_sku and o.mp_order_id is not null
   and o.status in ('awaiting_payment','approved') and o.created_at>=now()-interval '10 minutes'
   order by created_at desc limit 1;
   if ref is null then return;end if;
 elsif p_stage<>'start' then return;end if;
 insert into miani_metrics.events(sid,stage,sku,order_id) values(p_sid,p_stage,p_sku,ref) on conflict do nothing;
end $$;
revoke all on function public.miani_measure(uuid,text,text) from public;
grant execute on function public.miani_measure(uuid,text,text) to anon,authenticated;
create function public.miani_audience(p_days integer default 30) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb; today date:=(now() at time zone 'America/Sao_Paulo')::date; since_ts timestamptz;
begin
 if auth.uid() is null or public.is_arquivo_sombrio_admin() is not true then raise exception 'Acesso restrito' using errcode='42501';end if;
 if p_days is null or p_days not in (7,30,90) then raise exception 'Período inválido';end if;
 since_ts:=(today-(p_days-1))::timestamp at time zone 'America/Sao_Paulo';
 with offers(sku) as (values('os-dias-de-outubro'),('fora-da-planta'),('combo-helena-ward')),
 orders as (
 select o.*, (o.status='approved' and o.mp_verified_at is not null and o.mp_order_id is not null) paid
 from public.miani_pix_orders o where o.created_at>=since_ts
 and not(o.book_slug='os-dias-de-outubro' and o.amount_cents=100 and o.created_at=timestamptz '2026-12-15 01:59:44.27704+00')
 ),
 events as (
 select e.sid,e.sku,e.stage,coalesce(o.paid,false) paid from miani_metrics.events e
 left join orders o on o.id=e.order_id where e.at_time>=since_ts
 ),
 sessions as (
 select sid,bool_or(stage='catalog') catalog,bool_or(stage='preview') preview,bool_or(stage='store') store,
 bool_or(stage='start' or stage='issued') started,bool_or(stage='issued') issued,bool_or(paid) paid
 from events group by sid
 ),
 activity as (
 select reader,sku,count(*) visits,max(day) lastday,
 (array_agg(section_no order by day desc))[1] lastsec,
 max(pct) pct,bool_or(finished) finished from miani_metrics.days
 where day>=today-(p_days-1) group by reader,sku
 ),
 pauses as (
 select a.sku,lastsec,count(*) readers from activity a
 where not finished and lastday<=today-7 group by a.sku,lastsec
 ),
 book as (
 select b.sku,count(a.reader) readers,count(*) filter(where a.finished) finished,
 round(avg(a.pct),1) progress,count(*) filter(where visits>1) returning_readers,
 round(avg(visits),1) frequency,
 (select jsonb_agg(to_jsonb(p)) from (select lastsec,readers from pauses where sku=b.sku order by readers desc,lastsec limit 3) p) paused
 from offers b left join activity a using(sku) where b.sku<>'combo-helena-ward' group by b.sku
 ),
 sales as (
 select f.sku,count(o.id) filter(where mp_order_id is not null) issued,
 count(*) filter(where o.paid) paid,
 count(*) filter(where o.status in ('awaiting_payment','pending') and o.mp_order_id is not null) pending,
 count(*) filter(where o.status in ('cancelled','rejected') and o.mp_order_id is not null) closed,
 (select count(distinct e.sid) from events e where e.sku=f.sku and stage='preview') samples,
 (select count(distinct e.sid) from events e where e.sku=f.sku and stage in ('start','issued')) starts
 from offers f left join orders o on o.book_slug=f.sku group by f.sku
 )
 select jsonb_build_object('asof',now(),'since',today-(p_days-1),
 'books',(select jsonb_agg(to_jsonb(b) order by sku desc) from book b),
 'sales',(select jsonb_agg(to_jsonb(s) order by sku desc) from sales s),
 'active',(select jsonb_build_object('week',count(distinct reader) filter(where day>=today-6),'month',count(distinct reader) filter(where day>=today-29)) from miani_metrics.days where day>=today-29),
 'readers',(select count(distinct reader) from activity),
 'sessions',(select jsonb_build_object('total',count(*),'catalog',count(*) filter(where catalog),'preview',count(*) filter(where preview),
 'store',count(*) filter(where store),'starts',count(*) filter(where started),'issued',count(*) filter(where issued),'paid',count(*) filter(where paid),
 'converted',count(*) filter(where catalog and paid),'sampleBuyers',count(*) filter(where preview and paid)) from sessions))
 into result;
 return result;
end $$;
revoke all on function public.miani_audience(integer) from public,anon,authenticated;
grant execute on function public.miani_audience(integer) to authenticated;
select cron.schedule('miani-metrics-retention','15 4 * * *',$clean$
delete from miani_metrics.events where at_time < now()-interval '90 days';
delete from miani_metrics.days where day < (now() at time zone 'America/Sao_Paulo')::date-89;
$clean$);