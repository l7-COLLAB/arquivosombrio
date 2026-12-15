alter table public.miani_pix_orders add column confirmation_sent_at timestamptz;
update public.miani_private_trial set expires_at=now() where expires_at>now() and exists
 (select 1 from public.miani_pix_orders o where o.buyer_id=miani_private_trial.buyer_id and o.amount_cents=100 and o.status='approved');
create table public.miani_devices(
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users on delete cascade,
 fingerprint bytea not null, label text not null, last_seen timestamptz not null default now(), unique(owner_id,fingerprint));
create table public.miani_progress(
 owner_id uuid references auth.users on delete cascade, book_slug text references public.miani_digital_books,
 section_no integer not null, position numeric not null check(position between 0 and 1), updated_at timestamptz not null default now(),
 primary key(owner_id,book_slug));
alter table public.miani_devices enable row level security;
alter table public.miani_progress enable row level security;
revoke all on public.miani_devices,public.miani_progress from public,anon,authenticated;
grant select(id,label,last_seen),delete on public.miani_devices to authenticated;
grant select on public.miani_progress to authenticated;
create policy own_device_list on public.miani_devices for select to authenticated using(owner_id=(select auth.uid()));
create policy own_device_remove on public.miani_devices for delete to authenticated using(owner_id=(select auth.uid()));
create policy own_reading_list on public.miani_progress for select to authenticated using(owner_id=(select auth.uid()));

create function public.miani_reader(p_book text,p_section int,p_device uuid,p_label text,p_position numeric default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid();
 fp bytea:=sha256(convert_to(p_device::text,'UTF8'));
 content jsonb;
begin
 if uid is null or auth.role() is distinct from 'authenticated' or p_device is null
 or coalesce(auth.jwt()->>'is_anonymous','false')<>'false'
 or not exists(select 1 from public.miani_pix_orders o where o.buyer_id=uid and o.status='approved'
 and o.book_slug in(p_book,'combo-helena-ward')) then return null;end if;
 if p_position is not null then
  if not exists(select from public.miani_devices d where d.owner_id=uid and d.fingerprint=fp)
   or not exists(select from public.miani_reader_sections s where s.book_slug=p_book and s.section_no=p_section)
   then return null;end if;
  insert into public.miani_progress values(uid,p_book,p_section,p_position,clock_timestamp())
  on conflict(owner_id,book_slug) do update set section_no=excluded.section_no,position=excluded.position,updated_at=excluded.updated_at;
  return '{"saved":true}'::jsonb;
 end if;
 content:=public.miani_read_section(p_book,p_section);
 if content is null then return null;end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text,185));
 update public.miani_devices set last_seen=now() where owner_id=uid and fingerprint=fp;
 if not found then
  if (select count(*) from public.miani_devices where owner_id=uid)>=3 then return '{"limit":true}'::jsonb;end if;
  insert into public.miani_devices(owner_id,fingerprint,label) values(uid,fp,left(coalesce(p_label,'Navegador'),60));
 end if;
 return content;
end $$;
revoke all on function public.miani_reader(text,integer,uuid,text,numeric) from public,anon;
grant execute on function public.miani_reader(text,integer,uuid,text,numeric) to authenticated;
