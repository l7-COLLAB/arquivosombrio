-- Optional, per-page hook exposures; no user/session/account identifier.
create table public.hook_exposures (
    view_id uuid not null,
    editoria text not null check (editoria in ('dossies','garimpo')),
    case_id bigint not null check (case_id > 0),
    surface text not null check (surface in ('home_dossies','home_garimpo','home_destaque','dossies','garimpo')),
    hook text not null check (char_length(hook) between 8 and 120 and position(':' in hook)>1),
    clicked boolean not null default false,
    created_at timestamptz not null default now(),
    primary key (view_id, editoria, case_id, surface, hook)
);
create index hook_exposures_date_idx on public.hook_exposures(created_at);
alter table public.hook_exposures enable row level security;
revoke all on table public.hook_exposures from public, anon, authenticated;
grant select on table public.hook_exposures to authenticated;
grant select, insert, update, delete on table public.hook_exposures to service_role;
create policy hook_exposures_admin_read on public.hook_exposures for select to authenticated
using ((select public.is_arquivo_sombrio_admin()));

-- Only the rate-limited Edge Function may ingest. A click counts as an exposure
-- even when the reader opens the link before the visibility timer expires.
create function public.ingest_hook_exposures(p_events jsonb)
returns integer language plpgsql security invoker set search_path = '' as $$
declare inserted integer;
begin
  if jsonb_typeof(p_events) is distinct from 'array' or jsonb_array_length(p_events) not between 1 and 40 then
    raise exception 'invalid batch';
  end if;
  with input as (
    select view_id, editoria, case_id, surface, hook, bool_or(clicked) as clicked
    from jsonb_to_recordset(p_events) as x(view_id uuid, editoria text, case_id bigint, surface text, hook text, clicked boolean)
    where view_id is not null and case_id > 0 and char_length(hook) between 8 and 120
      and position(':' in hook)>1 and clicked is not null
      and ((editoria='dossies' and surface in ('home_dossies','home_destaque','dossies'))
        or (editoria='garimpo' and surface in ('home_garimpo','home_destaque','garimpo')))
    group by view_id, editoria, case_id, surface, hook
  ), valid as (
    select i.* from input i where
      (i.editoria='dossies' and exists (select 1 from public."Casos" c where c.id=i.case_id and c.status_publicacao='publicado' and (c.published_at is null or c.published_at<=now())))
      or (i.editoria='garimpo' and exists (select 1 from public.casos_diarios c where c.id=i.case_id and c.status_publicacao='publicado' and (c.publicado_em is null or c.publicado_em<=now())))
  )
  insert into public.hook_exposures as old (view_id,editoria,case_id,surface,hook,clicked)
  select view_id,editoria,case_id,surface,hook,clicked from valid
  on conflict (view_id,editoria,case_id,surface,hook)
  do update set clicked=old.clicked or excluded.clicked
  where excluded.clicked and not old.clicked;
  get diagnostics inserted = row_count;
  return inserted;
end $$;
revoke all on function public.ingest_hook_exposures(jsonb) from public, anon, authenticated;
grant execute on function public.ingest_hook_exposures(jsonb) to service_role;

create function public.admin_hook_ctr(p_days integer default 30, p_editoria text default null, p_surface text default null)
returns table(editoria text,case_id bigint,hook text,impressions bigint,clicks bigint,ctr numeric)
language plpgsql stable security invoker set search_path = '' as $$
begin
  if not public.is_arquivo_sombrio_admin() then raise exception 'admin only' using errcode='42501'; end if;
  if p_days is null or p_days not in (7,30,90) then raise exception 'invalid period'; end if;
  if p_editoria is not null and p_editoria not in ('dossies','garimpo') then raise exception 'invalid editoria'; end if;
  if p_surface is not null and p_surface not in ('home_dossies','home_garimpo','home_destaque','dossies','garimpo') then raise exception 'invalid surface'; end if;
  return query select e.editoria,e.case_id,e.hook,count(*),count(*) filter(where e.clicked),
    round(100.0*count(*) filter(where e.clicked)/count(*),2)
  from public.hook_exposures e
  where e.created_at>=now()-make_interval(days=>p_days)
    and (p_editoria is null or e.editoria=p_editoria)
    and (p_surface is null or e.surface=p_surface)
  group by e.editoria,e.case_id,e.hook
  order by count(*) filter(where e.clicked) desc,count(*) desc,e.editoria,e.case_id,e.hook;
end $$;
revoke all on function public.admin_hook_ctr(integer,text,text) from public, anon, authenticated;
grant execute on function public.admin_hook_ctr(integer,text,text) to authenticated;

-- Same bounded retention as existing reader analytics.
select cron.schedule('hook_analytics_retention_90_days','25 4 * * *',
  $$delete from public.hook_exposures where created_at < now()-interval '90 days'$$);
