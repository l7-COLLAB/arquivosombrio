create or replace function public.exigir_titulo_vitrine() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.status_publicacao in ('publicado','agendado') then
    if tg_op = 'INSERT' then
      if not public.validar_titulo_vitrine(new.titulo_vitrine) then raise exception 'Título de vitrine obrigatório: Nome do caso: gancho factual (até 120 caracteres).' using errcode='23514'; end if;
    elsif old.status_publicacao is distinct from new.status_publicacao or new.titulo_vitrine is distinct from old.titulo_vitrine then
      if not public.validar_titulo_vitrine(new.titulo_vitrine) then raise exception 'Título de vitrine obrigatório: Nome do caso: gancho factual (até 120 caracteres).' using errcode='23514'; end if;
    end if;
  end if;
  return new;
end $$;
create or replace function public.exigir_gancho_agendamento() returns trigger language plpgsql security invoker set search_path = '' as $$
declare gancho text;
begin
  if new.schedule_status = 'scheduled' and new.content_type in ('dossie','caso_diario') then
    if new.content_type = 'dossie' then
      select titulo_vitrine into gancho from public."Casos" where id::text=new.record_id;
    else
      select titulo_vitrine into gancho from public.casos_diarios where id::text=new.record_id;
    end if;
    if not public.validar_titulo_vitrine(gancho) then raise exception 'Preencha o título de vitrine do caso antes de agendar.' using errcode='23514'; end if;
  end if;
  return new;
end $$;
create trigger trg_exigir_gancho_agendamento before insert or update of editorial_status,schedule_status,scheduled_for on public.admin_v2_content_state for each row execute function public.exigir_gancho_agendamento();
