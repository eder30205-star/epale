begin;
-- Atomic per-account hourly quota, independent of concurrent request counts.
create table if not exists public.pana_os_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check(kind in ('chat','voice')),
  bucket timestamptz not null,
  used int not null check(used>0),
  primary key(user_id,kind,bucket)
);
alter table public.pana_os_usage enable row level security;
revoke all on public.pana_os_usage from public,anon,authenticated;
create or replace function public.pana_os_consume_budget(p_kind text)
returns boolean language plpgsql security definer set search_path=public as $$
declare uid uuid:=auth.uid(); lim int; n int;
begin
  if uid is null then raise exception 'Sin sesión'; end if;
  lim:=case p_kind when 'chat' then 60 when 'voice' then 20 else null end;
  if lim is null then raise exception 'Tipo inválido'; end if;
  insert into public.pana_os_usage(user_id,kind,bucket,used) values(uid,p_kind,date_trunc('hour',now()),1)
  on conflict(user_id,kind,bucket) do update set used=pana_os_usage.used+1 where pana_os_usage.used<lim
  returning used into n;
  return n is not null;
end $$;
revoke all on function public.pana_os_consume_budget(text) from public,anon;
grant execute on function public.pana_os_consume_budget(text) to authenticated;
select cron.schedule('pana-os-usage-cleanup','40 2 * * *','delete from public.pana_os_usage where bucket < now()-interval ''30 days''');

-- Only allow recognized HTTPS push providers. Existing browsers with new push
-- domains must be staged and explicitly reviewed before allowing them.
create or replace function public.guardar_push(p_sub jsonb)
returns void language plpgsql security definer set search_path=public as $$
declare ep text:=p_sub->>'endpoint'; uid uuid:=auth.uid();
begin
  if uid is null then raise exception 'Sin sesión'; end if;
  if ep is null or length(ep)>4096 or ep !~ '^https://(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)/'
    or jsonb_typeof(p_sub->'keys') is distinct from 'object' or length(coalesce(p_sub->'keys'->>'p256dh','')) not between 50 and 200
    or length(coalesce(p_sub->'keys'->>'auth','')) not between 16 and 100 then raise exception 'Suscripción inválida'; end if;
  perform pg_advisory_xact_lock(hashtextextended(ep,0));
  if exists(select 1 from public.push_subscriptions where subscription::jsonb->>'endpoint'=ep and user_id<>uid) then
    raise exception 'Vuelve a registrar las notificaciones en este dispositivo';
  end if;
  delete from public.push_subscriptions where subscription::jsonb->>'endpoint'=ep and user_id=uid;
  insert into public.push_subscriptions(user_id,subscription) values(uid,p_sub);
end $$;
revoke all on function public.guardar_push(jsonb) from public,anon;
grant execute on function public.guardar_push(jsonb) to authenticated;
revoke all on function public.borrar_push(text) from public,anon,authenticated;
grant execute on function public.borrar_push(text) to service_role;
commit;
