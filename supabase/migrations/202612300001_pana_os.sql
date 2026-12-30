-- Additive migration. Apply only after existing Épale messaging, PANA v3/v4
-- and autopost SQL are installed in a staging database. Never seed private data.
begin;
create table if not exists public.epale_reports (
  id bigint generated always as identity primary key,
  reporter_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  post_id text not null,
  reason text not null check (reason in ('Contenido sexual o inapropiado','Acoso o bullying','Discurso de odio','Informacion falsa','Spam o publicidad','Otro motivo','Estafa')),
  status text not null default 'pending' check (status in ('pending','reviewed','dismissed')),
  created_at timestamptz not null default now(),
  unique(reporter_id,post_id)
);
alter table public.epale_reports enable row level security;
revoke all on public.epale_reports from public, anon, authenticated;
grant select on public.epale_reports to authenticated;
grant insert(post_id,reason) on public.epale_reports to authenticated;
grant usage on sequence public.epale_reports_id_seq to authenticated;
create policy epale_report_self on public.epale_reports for select to authenticated using (reporter_id=auth.uid() or public.pana_es_admin());
create policy epale_report_insert on public.epale_reports for insert to authenticated with check (
  reporter_id=auth.uid() and status='pending' and exists(select 1 from public.posts p where p.id::text=epale_reports.post_id)
);
create or replace function public.epale_report_post(p_post_id text,p_reason text)
returns boolean language plpgsql security invoker set search_path=public as $$
begin
  if auth.uid() is null then raise exception 'Sin sesión'; end if;
  insert into public.epale_reports(post_id,reason) values(p_post_id,p_reason)
  on conflict(reporter_id,post_id) do nothing;
  return true;
end $$;
revoke all on function public.epale_report_post(text,text) from public,anon;
grant execute on function public.epale_report_post(text,text) to authenticated;
create or replace function public.epale_review_report(p_id bigint,p_status text)
returns boolean language plpgsql security definer set search_path=public as $$
begin
  if not public.pana_es_admin() then raise exception 'Solo administradores'; end if;
  if p_status not in ('reviewed','dismissed') then raise exception 'Estado inválido'; end if;
  update public.epale_reports set status=p_status where id=p_id and status='pending';
  return found;
end $$;
revoke all on function public.epale_review_report(bigint,text) from public,anon;
grant execute on function public.epale_review_report(bigint,text) to authenticated;

-- One-time reminders are deliberately the only new autonomous action.
-- No free-text code, shell execution, financial operations or third-party access.
create table if not exists public.pana_os_reminders (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check(char_length(btrim(title)) between 1 and 200),
  due_at timestamptz not null,
  status text not null default 'pending' check(status in ('pending','sent','cancelled')),
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index if not exists pana_os_due_idx on public.pana_os_reminders(due_at) where status='pending';
create index if not exists pana_os_user_idx on public.pana_os_reminders(user_id,created_at desc);
alter table public.pana_os_reminders enable row level security;
revoke all on public.pana_os_reminders from public,anon,authenticated;
grant select on public.pana_os_reminders to authenticated;
create policy pana_os_reminders_owner on public.pana_os_reminders for select to authenticated using(user_id=auth.uid());
create or replace function public.pana_os_create_reminder(p_title text,p_due_at timestamptz)
returns bigint language plpgsql security definer set search_path=public as $$
declare uid uuid:=auth.uid(); rid bigint;
begin
  if uid is null then raise exception 'Sin sesión'; end if;
  if p_title is null or char_length(btrim(p_title)) not between 1 and 200 or p_due_at is null or p_due_at <= now() or p_due_at > now()+interval '1 year' then
    raise exception 'Recordatorio inválido';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
  if (select count(*) from public.pana_os_reminders where user_id=uid and status='pending') >= 30 then raise exception 'Máximo 30 recordatorios pendientes'; end if;
  if (select count(*) from public.pana_os_reminders where user_id=uid and created_at > now()-interval '1 day') >= 50 then raise exception 'Límite diario'; end if;
  insert into public.pana_os_reminders(user_id,title,due_at) values(uid,btrim(p_title),p_due_at) returning id into rid;
  return rid;
end $$;
revoke all on function public.pana_os_create_reminder(text,timestamptz) from public,anon;
grant execute on function public.pana_os_create_reminder(text,timestamptz) to authenticated;
create or replace function public.pana_os_cancel_reminder(p_id bigint)
returns boolean language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null then raise exception 'Sin sesión'; end if;
  update public.pana_os_reminders set status='cancelled' where id=p_id and user_id=auth.uid() and status='pending';
  return found;
end $$;
revoke all on function public.pana_os_cancel_reminder(bigint) from public,anon;
grant execute on function public.pana_os_cancel_reminder(bigint) to authenticated;
create or replace function public.pana_os_dispatch_reminders()
returns integer language plpgsql security definer set search_path=public as $$
declare n integer;
begin
  with due as (select id from public.pana_os_reminders where status='pending' and due_at<=now() order by due_at,id limit 100 for update skip locked),
  sent as (update public.pana_os_reminders r set status='sent',sent_at=now() from due where r.id=due.id returning r.user_id)
  insert into public.notifications(user_id,from_name,type,post_id)
  select user_id,'Pana: tienes un recordatorio pendiente. Abre Mis tareas.','pana_alerta',null from sent;
  get diagnostics n=row_count;
  return n;
end $$;
revoke all on function public.pana_os_dispatch_reminders() from public,anon,authenticated;
-- Generic notifications: private titles never copied into lock-screen push payloads.
-- Delivery here = in-app notification inserted transactionally, not guaranteed push.

-- Continuous improvement: aggregate signals only. Never copy conversation text.
create table if not exists public.pana_os_evaluations (
  day date primary key,
  feedback_total integer not null,
  negative_total integer not null,
  tool_total integer not null,
  tool_failures integer not null,
  proposal text not null,
  status text not null default 'pending' check(status in ('pending','reviewed')),
  created_at timestamptz not null default now()
);
alter table public.pana_os_evaluations enable row level security;
revoke all on public.pana_os_evaluations from public,anon,authenticated;
grant select on public.pana_os_evaluations to authenticated;
create policy pana_os_eval_admin on public.pana_os_evaluations for select to authenticated using(public.pana_es_admin());
create or replace function public.pana_os_evaluate()
returns void language plpgsql security definer set search_path=public as $$
declare d date:=(now() at time zone 'UTC')::date-1; f int; neg int; t int; bad int;
begin
  select count(*),count(*) filter(where rating=-1) into f,neg from public.pana_feedback
    where created_at >= d::timestamp at time zone 'UTC' and created_at < (d+1)::timestamp at time zone 'UTC';
  select count(*),count(*) filter(where not ok) into t,bad from public.pana_tool_logs
    where created_at >= d::timestamp at time zone 'UTC' and created_at < (d+1)::timestamp at time zone 'UTC';
  insert into public.pana_os_evaluations(day,feedback_total,negative_total,tool_total,tool_failures,proposal)
  values(d,f,neg,t,bad,case when t>=10 and bad*5>=t then 'Revisar errores de herramientas y añadir pruebas de regresión.'
    when f>=5 and neg*5>=f then 'Evaluar respuestas con casos sintéticos y revisar instrucciones.'
    when f=0 and t=0 then 'Sin señales suficientes; comprobar observabilidad.'
    else 'Continuar seguimiento; sin cambio automático.' end)
  on conflict(day) do nothing;
end $$;
revoke all on function public.pana_os_evaluate() from public,anon,authenticated;
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('pana-os-reminders','* * * * *','select public.pana_os_dispatch_reminders()');
select cron.schedule('pana-os-evaluate','15 2 * * *','select public.pana_os_evaluate()');
create or replace function public.pana_os_review_evaluation(p_day date)
returns boolean language plpgsql security definer set search_path=public as $$
begin
  if not public.pana_es_admin() then raise exception 'Solo administradores'; end if;
  update public.pana_os_evaluations set status='reviewed' where day=p_day and status='pending';
  return found;
end $$;
revoke all on function public.pana_os_review_evaluation(date) from public,anon;
grant execute on function public.pana_os_review_evaluation(date) to authenticated;
-- Existing feedback may be read/deleted by its owner, but new ratings must
-- reference their own assistant messages even when bypassing the Edge Function.
drop policy if exists pana_feedback_owner on public.pana_feedback;
create policy pana_feedback_owner on public.pana_feedback for all to authenticated
using (auth.uid()=user_id)
with check (auth.uid()=user_id and exists (
  select 1 from public.pana_messages m where m.id::text=message_id and m.user_id=auth.uid() and m.role='assistant'
));
commit;
