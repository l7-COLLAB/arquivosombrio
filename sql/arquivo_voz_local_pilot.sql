-- Arquivo Voz Local — proposta de migração aditiva. Homologar antes de aplicar.
begin;
create table if not exists public.arquivo_voz_local_workers (
 id uuid primary key default gen_random_uuid(),
 name text not null check (length(name) between 1 and 80),
 token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
 enabled boolean not null default true,
 created_at timestamptz not null default now(),
 last_seen timestamptz,
 owner_id uuid not null,
 pilot_job_id uuid references public.arquivo_voz_cloud_jobs(id)
);
alter table public.arquivo_voz_local_workers enable row level security;
revoke all on public.arquivo_voz_local_workers from public, anon, authenticated;
grant select,insert,update on public.arquivo_voz_local_workers to service_role;

alter table public.arquivo_voz_cloud_jobs
 add column if not exists local_worker_id uuid references public.arquivo_voz_local_workers(id),
 add column if not exists local_lease uuid,
 add column if not exists local_lease_until timestamptz,
 add column if not exists local_progress integer not null default 0 check(local_progress between 0 and 100),
 add column if not exists local_attempts integer not null default 0,
 add column if not exists local_next_attempt timestamptz,
 add column if not exists local_uploaded_bytes bigint,
 add column if not exists local_duration_seconds numeric,
 add column if not exists local_sha256 text;
-- Published only, including the original publication timestamp gate.
-- Keep the current source hash convention used by the public player.
create or replace view public.arquivo_voz_local_catalog with (security_invoker=true) as
select 'dossie'::text content_type,c.id::bigint content_id,c.titulo title,c.updated_at,
 concat_ws(E'\\n\\n',nullif(trim(c.titulo),''),nullif(trim(c.resumo),''),nullif(trim(c.historia),'')) narration
 from public."Casos" c where c.status_publicacao='publicado' and (c.published_at is null or c.published_at<=now())
union all
select 'garimpo',c.id,c.titulo,c.updated_at,public.archive_kokoro_text('garimpo',c.id)
 from public.casos_diarios c where c.status_publicacao='publicado' and (c.publicado_em is null or c.publicado_em<=now())
union all
select 'pericia',c.id,c.titulo,c.updated_at,public.archive_kokoro_text('pericia',c.id)
 from public.pericias c where c.status_publicacao='publicado' and (c.publicado_em is null or c.publicado_em<=now())
union all
select 'lenda',c.id,c.titulo,c.updated_at,public.archive_kokoro_text('lenda',c.id)
 from public.lendas c where c.status_publicacao='publicado' and (c.publicado_em is null or c.publicado_em<=now())
union all
select 'creepypasta',c.id,c.titulo,c.updated_at,public.archive_kokoro_text('creepypasta',c.id)
 from public.creepypastas c where c.status_publicacao='publicado' and (c.publicado_em is null or c.publicado_em<=now());
revoke all on public.arquivo_voz_local_catalog from public,anon,authenticated;
grant select on public.arquivo_voz_local_catalog to service_role;

-- No regeneration of a current manual import, current approved cloud result,
-- or current cloud review. The existing Lizzie Borden exception is retained.
create or replace view public.arquivo_voz_local_coverage with (security_invoker=true) as
select c.content_type,c.content_id,c.title,c.updated_at,md5(c.narration) source_hash,
 case
 when exists(select 1 from public.arquivo_voz_manual_imports m where m.content_type=c.content_type and m.content_id=c.content_id and m.status='approved' and m.audio_path is not null and m.source_updated_at is not distinct from c.updated_at)
 or exists(select 1 from public.arquivo_voz_cloud_jobs j where j.content_type=c.content_type and j.content_id=c.content_id and j.status='approved' and j.audio_path is not null and
 case when c.content_type='dossie' then public.is_dossier_audio_current(j.id) else public.is_remaining_archive_audio_current(j.id) end) then 'approved'
 when exists(select 1 from public.arquivo_voz_manual_imports m where m.content_type=c.content_type and m.content_id=c.content_id and m.status='review' and m.audio_path is not null and m.source_updated_at is not distinct from c.updated_at)
 or exists(select 1 from public.arquivo_voz_cloud_jobs j where j.content_type=c.content_type and j.content_id=c.content_id and j.status='review' and j.audio_path is not null and j.source_hash=md5(c.narration)) then 'review'
 when exists(select 1 from public.arquivo_voz_cloud_jobs j where j.content_type=c.content_type and j.content_id=c.content_id and j.status='running' and j.source_hash=md5(c.narration)) then 'running'
 when exists(select 1 from public.arquivo_voz_cloud_jobs j where j.content_type=c.content_type and j.content_id=c.content_id and j.status='pending' and j.source_hash=md5(c.narration)) then 'pending'
 when exists(select 1 from public.arquivo_voz_cloud_jobs j where j.content_type=c.content_type and j.content_id=c.content_id and j.status in ('failed','cancelled') and j.source_hash=md5(c.narration)) then 'failed'
 else 'missing' end state
 from public.arquivo_voz_local_catalog c;
revoke all on public.arquivo_voz_local_coverage from public,anon,authenticated;
grant select on public.arquivo_voz_local_coverage to service_role;

create or replace function public.arquivo_voz_local_sync() returns integer
language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
 -- Keep all pre-existing jobs; the claim function filters outdated and scheduled content.
 insert into public.arquivo_voz_cloud_jobs(content_type,content_id,source_hash,narration_text,voice,speed,status)
 select c.content_type,c.content_id,md5(c.narration),c.narration,'pf_dora',0.92,'pending'
 from public.arquivo_voz_local_catalog c join public.arquivo_voz_local_coverage s using(content_type,content_id)
 where s.state='missing' and length(trim(coalesce(c.narration,''))) between 200 and 200000
 -- The exceptional dossier must be handled editorially after revision; the existing public player has a special hash rule.
 and not(c.content_type='dossie' and c.content_id=4)
 on conflict(content_type,content_id,source_hash) do nothing;
 get diagnostics n=row_count;
 return n;
end $$;

create or replace function public.arquivo_voz_local_claim(p_worker uuid)
returns setof public.arquivo_voz_cloud_jobs language plpgsql security invoker set search_path='' as $$
begin
 perform 1 from public.arquivo_voz_local_workers where id=p_worker and enabled for update;
 if not found then raise exception 'worker disabled'; end if;
 -- Expired leases from this local system only. Never reclaim old cloud workers.
 update public.arquivo_voz_cloud_jobs set status=case when local_attempts>=3 then 'failed' else 'pending' end,
 local_worker_id=null,local_lease=null,local_lease_until=null,local_progress=0,updated_at=now(),error='Hospedeiro interrompido; lease expirado'
 where status='running' and local_lease_until<now() and local_worker_id is not null;
 if exists(select 1 from public.arquivo_voz_cloud_jobs where status='running' and local_worker_id=p_worker and local_lease_until>now()) then return; end if;
 return query with candidate as (
 select j.id from public.arquivo_voz_cloud_jobs j
 join public.arquivo_voz_local_coverage c on c.content_type=j.content_type and c.content_id=j.content_id and c.source_hash=j.source_hash
 where j.status='pending' and c.state='pending' and j.local_attempts<3 and (j.local_next_attempt is null or j.local_next_attempt<=now())
 and (select w.pilot_job_id is null or w.pilot_job_id=j.id from public.arquivo_voz_local_workers w where w.id=p_worker)
 and j.source_hash=md5(j.narration_text) and public.is_kokoro_job_snapshot_current(j.id)
 order by j.priority desc,j.created_at,j.id for update of j skip locked limit 1),
 bind_pilot as (update public.arquivo_voz_local_workers w set pilot_job_id=candidate.id from candidate where w.id=p_worker returning w.id)
 update public.arquivo_voz_cloud_jobs j set status='running',local_worker_id=p_worker,local_lease=gen_random_uuid(),
 local_lease_until=now()+interval '5 minutes',local_attempts=j.local_attempts+1,attempts=j.attempts+1,local_progress=0,updated_at=now(),error=null
 from candidate,bind_pilot where j.id=candidate.id returning j.*;
end $$;

create or replace function public.arquivo_voz_local_heartbeat(p_worker uuid,p_job uuid,p_lease uuid,p_progress integer)
returns boolean language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
 update public.arquivo_voz_cloud_jobs j set local_lease_until=now()+interval '5 minutes',
 local_progress=greatest(j.local_progress,least(99,greatest(0,p_progress))),updated_at=now()
 where id=p_job and status='running' and local_worker_id=p_worker and local_lease=p_lease and local_lease_until>now()
 and exists(select 1 from public.arquivo_voz_local_workers w where w.id=p_worker and w.enabled)
 and exists(select 1 from public.arquivo_voz_local_catalog c where c.content_type=j.content_type and c.content_id=j.content_id and md5(c.narration)=j.source_hash)
 and public.is_kokoro_job_snapshot_current(j.id);
 get diagnostics n=row_count;
 return n=1;
end $$;

create or replace function public.arquivo_voz_local_finish(p_worker uuid,p_job uuid,p_lease uuid,p_path text,p_size bigint,p_duration numeric,p_sha text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
 if p_size not between 1024 and 104857600 or p_duration<=0 or p_sha !~ '^[0-9a-f]{64}$' then raise exception 'invalid audio metadata'; end if;
 update public.arquivo_voz_cloud_jobs j set status='review',audio_path=p_path,local_progress=100,
 local_uploaded_bytes=p_size,local_duration_seconds=p_duration,local_sha256=p_sha,
 local_worker_id=null,local_lease=null,local_lease_until=null,error=null,updated_at=now()
 where id=p_job and status='running' and local_worker_id=p_worker and local_lease=p_lease and local_lease_until>now()
 and p_path=('local-kokoro/'||j.content_type||'/'||j.content_id||'/'||j.id||'/'||p_lease||'.mp3')
 and exists(select 1 from public.arquivo_voz_local_workers w where w.id=p_worker and w.enabled)
 and exists(select 1 from public.arquivo_voz_local_catalog c where c.content_type=j.content_type and c.content_id=j.content_id and md5(c.narration)=j.source_hash)
 and public.is_kokoro_job_snapshot_current(j.id);
 get diagnostics n=row_count;
 return n=1;
end $$;

create or replace function public.arquivo_voz_local_fail(p_worker uuid,p_job uuid,p_lease uuid,p_error text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
 update public.arquivo_voz_cloud_jobs set status=case when local_attempts>=3 then 'failed' else 'pending' end,
 local_next_attempt=now()+interval '3 minutes',local_worker_id=null,local_lease=null,local_lease_until=null,local_progress=0,
 error=left(coalesce(p_error,'Falha local'),240),updated_at=now()
 where id=p_job and status='running' and local_worker_id=p_worker and local_lease=p_lease and local_lease_until>now();
 get diagnostics n=row_count;
 return n=1;
end $$;

revoke all on function public.arquivo_voz_local_sync(),public.arquivo_voz_local_claim(uuid),public.arquivo_voz_local_heartbeat(uuid,uuid,uuid,integer),public.arquivo_voz_local_finish(uuid,uuid,uuid,text,bigint,numeric,text),public.arquivo_voz_local_fail(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.arquivo_voz_local_sync(),public.arquivo_voz_local_claim(uuid),public.arquivo_voz_local_heartbeat(uuid,uuid,uuid,integer),public.arquivo_voz_local_finish(uuid,uuid,uuid,text,bigint,numeric,text),public.arquivo_voz_local_fail(uuid,uuid,uuid,text) to service_role;
commit;
