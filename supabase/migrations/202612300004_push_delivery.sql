-- Optional but recommended: install before deploying the updated epale-push.
-- Depends on the Vault-backed worker auth migration.
begin;
alter table public.notifications add column if not exists push_state text;
alter table public.notifications alter column push_state set default 'queued';
alter table public.notifications add column if not exists push_attempts integer not null default 0;
alter table public.notifications add column if not exists push_claim_until timestamptz;
alter table public.notifications add column if not exists push_next_attempt_at timestamptz;
create index if not exists notifications_push_queue on public.notifications(push_next_attempt_at)
  where push_state in ('queued','processing');
create table if not exists public.epale_push_delivery (
  notification_id text not null,
  subscription_id text not null,
  result text not null check(result in ('delivered','skipped')),
  created_at timestamptz not null default now(),
  primary key(notification_id,subscription_id)
);
alter table public.epale_push_delivery enable row level security;
revoke all on public.epale_push_delivery from public,anon,authenticated;
grant select,insert,update on public.epale_push_delivery to service_role;
create or replace function public.epale_claim_push(p_id text)
returns setof public.notifications language plpgsql security definer set search_path=public as $$
begin
  return query update public.notifications
    set push_state='processing',push_claim_until=now()+interval '2 minutes',push_attempts=push_attempts+1
    where id::text=p_id and push_enviado_at is null and push_state in ('queued','processing')
      and push_attempts<5 and (push_claim_until is null or push_claim_until<now())
      and (push_next_attempt_at is null or push_next_attempt_at<=now())
    returning *;
end $$;
revoke all on function public.epale_claim_push(text) from public,anon,authenticated;
grant execute on function public.epale_claim_push(text) to service_role;
create or replace function public.epale_retry_push()
returns void language plpgsql security definer set search_path=public as $$
declare r record;
begin
  update public.notifications set push_state='failed',push_claim_until=null
    where push_state='processing' and push_attempts>=5 and push_claim_until<now();
  for r in select id from public.notifications where push_state in ('queued','processing') and push_attempts<5
    and (push_claim_until is null or push_claim_until<now()) and (push_next_attempt_at is null or push_next_attempt_at<=now())
    order by push_next_attempt_at nulls first limit 100
  loop
    perform public.pana_internal_post('epale-push',jsonb_build_object('id',r.id));
  end loop;
  delete from public.epale_push_delivery where created_at<now()-interval '30 days';
end $$;
revoke all on function public.epale_retry_push() from public,anon,authenticated;
select cron.schedule('epale-push-retry','*/2 * * * *','select public.epale_retry_push()');
commit;
