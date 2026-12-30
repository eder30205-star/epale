-- Required before rolling out secured Edge Functions. Create Vault secrets
-- pana_scheduler_secret (same >=32-char random value as PANA_SCHEDULER_SECRET),
-- pana_gateway_key (existing anon JWT for gateway), pana_project_url (HTTPS project origin)
-- in STAGING first. Never paste secret values into source control.
begin;
do $$
begin
  if (select count(distinct name) from vault.decrypted_secrets where name in ('pana_scheduler_secret','pana_gateway_key','pana_project_url') and nullif(decrypted_secret,'') is not null) <> 3
  then raise exception 'Configure los tres secretos de Vault antes de migrar'; end if;
  if (select length(decrypted_secret) from vault.decrypted_secrets where name='pana_scheduler_secret' limit 1)<32
  then raise exception 'Secreto de scheduler demasiado corto'; end if;
end $$;
create or replace function public.pana_internal_post(p_function text,p_body jsonb)
returns bigint language plpgsql security definer set search_path=public,extensions as $$
declare secret text; gateway text; project text; req_id bigint;
begin
  if p_function not in ('pana-autopost','epale-push') then raise exception 'Función no autorizada'; end if;
  select decrypted_secret into strict secret from vault.decrypted_secrets where name='pana_scheduler_secret';
  select decrypted_secret into strict gateway from vault.decrypted_secrets where name='pana_gateway_key';
  select decrypted_secret into strict project from vault.decrypted_secrets where name='pana_project_url';
  if project !~ '^https://[a-z0-9-]+\.supabase\.co$' or length(secret)<32 then raise exception 'Configuración inválida'; end if;
  select net.http_post(url:=project||'/functions/v1/'||p_function,
    headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||gateway,'x-pana-scheduler-secret',secret),
    body:=p_body,timeout_milliseconds:=40000) into req_id;
  return req_id;
end $$;
revoke all on function public.pana_internal_post(text,jsonb) from public,anon,authenticated;
-- Retain active/inactive state and schedules of existing jobs; replace commands only.
do $$
declare j record; task text;
begin
  for j in select jobid,jobname from cron.job where jobname in ('pana-diario','pana-semanal','pana-tip','pana-pregunta','pana-consejo','pana-cultura','pana-comunidad') loop
    task:=substring(j.jobname from 6);
    perform cron.alter_job(j.jobid,command:=format('select public.pana_internal_post(%L,%L::jsonb)','pana-autopost',jsonb_build_object('job',task)::text));
  end loop;
end $$;
create or replace function public.notificacion_a_push()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.type='welcome' then return null; end if;
  begin
    perform public.pana_internal_post('epale-push',jsonb_build_object('id',new.id));
  exception when others then
    raise warning 'No se pudo encolar push';
  end;
  return null;
end $$;
commit;
