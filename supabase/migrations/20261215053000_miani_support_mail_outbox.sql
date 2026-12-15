create schema if not exists miani_private;
revoke all on schema miani_private from public, anon, authenticated;

create table miani_private.support_mail (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.miani_support(id) on delete cascade,
  event text not null check (event in ('opened', 'answered', 'adminRequest', 'refundReview')),
  event_at timestamptz not null,
  created_at timestamptz not null default now(),
  available_at timestamptz not null default now(),
  lease_id uuid,
  lease_until timestamptz,
  attempts integer not null default 0,
  payload jsonb,
  sent_at timestamptz,
  resend_id text,
  held_at timestamptz,
  reason text,
  unique (ticket_id, event)
);
revoke all on miani_private.support_mail from public, anon, authenticated;
alter table miani_private.support_mail enable row level security;
create index support_mail_ready on miani_private.support_mail(available_at, created_at)
  where sent_at is null and held_at is null;

create function miani_private.queue_support_mail()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into miani_private.support_mail (ticket_id, event, event_at)
    values
      (new.id, 'opened', new.created_at),
      (new.id, case when new.topic in ('Reembolso', 'Arrependimento')
                    then 'refundReview' else 'adminRequest' end, new.created_at)
    on conflict (ticket_id, event) do nothing;
  elsif old.answered_at is null and new.answered_at is not null then
    insert into miani_private.support_mail (ticket_id, event, event_at)
    values (new.id, 'answered', new.answered_at)
    on conflict (ticket_id, event) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function miani_private.queue_support_mail() from public, anon, authenticated;
create trigger miani_support_mail_events
after insert or update of answered_at on public.miani_support
for each row execute function miani_private.queue_support_mail();

create function public.miani_claim_support_mail(p_test boolean, p_after timestamptz)
returns table (
  id uuid, ticket_id uuid, event text, event_at timestamptz, lease_id uuid,
  attempts integer, payload jsonb, buyer uuid, topic text
)
language sql security definer set search_path = '' as $$
  with expired as (
    update miani_private.support_mail m
    set held_at = now(), reason = 'expired', payload = null
    where not p_test and m.sent_at is null and m.held_at is null
      and (m.lease_until is null or m.lease_until <= now())
      and m.created_at < now() - interval '20 hours'
  ), next_mail as (
    select m.id
    from miani_private.support_mail m
    join public.miani_support t on t.id = m.ticket_id
    left join auth.users u on u.id = t.buyer
    where m.sent_at is null and m.held_at is null and m.available_at <= now()
      and m.created_at >= greatest(p_after, now() - interval '20 hours')
      and (m.lease_until is null or m.lease_until <= now())
      and (not p_test or lower(u.email) = 'arquivosombrio3108@gmail.com')
    order by case when m.event = 'refundReview' then 0 else 1 end, m.created_at, m.id
    for update of m skip locked limit 1
  ), leased as (
    update miani_private.support_mail m
    set lease_id = gen_random_uuid(), lease_until = now() + interval '2 minutes',
        attempts = m.attempts + 1
    from next_mail
    where m.id = next_mail.id
    returning m.*
  )
  select m.id, m.ticket_id, m.event, m.event_at, m.lease_id, m.attempts,
         m.payload, t.buyer, t.topic
  from leased m join public.miani_support t on t.id = m.ticket_id;
$$;

create function public.miani_store_support_mail(p_id uuid, p_lease uuid, p_payload jsonb)
returns jsonb language sql security definer set search_path = '' as $$
  update miani_private.support_mail m set payload = coalesce(m.payload, p_payload)
  where m.id = p_id and m.lease_id = p_lease and m.lease_until > now()
    and m.sent_at is null and m.held_at is null
  returning payload;
$$;

create function public.miani_finish_support_mail(
  p_id uuid, p_lease uuid, p_outcome text, p_detail text default null
)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_outcome is null or p_outcome not in ('accepted', 'retry', 'hold') then
    raise exception 'invalid outcome';
  end if;
  update miani_private.support_mail
    set sent_at = case when p_outcome = 'accepted' then now() end,
        resend_id = case when p_outcome = 'accepted' then left(p_detail, 80) end,
        held_at = case when p_outcome = 'hold' then now() end,
        reason = case when p_outcome <> 'accepted' then left(p_detail, 50) end,
        available_at = now() + least(attempts, 12) * interval '5 minutes',
        payload = case when p_outcome = 'retry' then payload else null end,
        lease_id = null, lease_until = null
    where id = p_id and lease_id = p_lease and lease_until > now()
      and sent_at is null and held_at is null;
  return found;
end;
$$;

revoke all on function public.miani_claim_support_mail(boolean, timestamptz),
  public.miani_store_support_mail(uuid, uuid, jsonb),
  public.miani_finish_support_mail(uuid, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.miani_claim_support_mail(boolean, timestamptz),
  public.miani_store_support_mail(uuid, uuid, jsonb),
  public.miani_finish_support_mail(uuid, uuid, text, text)
  to service_role;
