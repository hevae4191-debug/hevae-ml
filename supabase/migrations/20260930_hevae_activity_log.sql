-- HEVAE — Phase 6 activity log for Student 360
create table if not exists public.hevae_activity_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  entity_type text not null check (length(trim(entity_type)) between 2 and 80),
  entity_id uuid,
  action text not null check (length(trim(action)) between 2 and 120),
  summary text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists hevae_activity_user_idx on public.hevae_activity_log(user_id, created_at desc);
create index if not exists hevae_activity_actor_idx on public.hevae_activity_log(actor_id, created_at desc);
alter table public.hevae_activity_log enable row level security;
drop policy if exists hevae_activity_staff_select on public.hevae_activity_log;
create policy hevae_activity_staff_select on public.hevae_activity_log for select to authenticated using (public.is_hevae_staff());
drop policy if exists hevae_activity_staff_insert on public.hevae_activity_log;
create policy hevae_activity_staff_insert on public.hevae_activity_log for insert to authenticated with check (public.is_hevae_staff() and actor_id = (select auth.uid()));
grant select, insert on table public.hevae_activity_log to authenticated;
create or replace function public.log_hevae_activity(
  p_user_id uuid,
  p_entity_type text,
  p_entity_id uuid,
  p_action text,
  p_summary text default null,
  p_metadata jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare v_id uuid;
begin
  if not public.is_hevae_staff() then raise exception 'not_authorized'; end if;
  insert into public.hevae_activity_log(user_id, actor_id, entity_type, entity_id, action, summary, metadata)
  values ((p_user_id),(select auth.uid()),trim(p_entity_type),p_entity_id,trim(p_action),nullif(trim(coalesce(p_summary,'')),''),coalesce(p_metadata,'{}'::jsonb))
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.log_hevae_activity(uuid,text,uuid,text,text,jsonb) from public, anon;
grant execute on function public.log_hevae_activity(uuid,text,uuid,text,text,jsonb) to authenticated;

create or replace function public.hevae_activity_trigger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_entity_id uuid;
  v_action text := lower(tg_op);
  v_summary text;
begin
  if not public.is_hevae_staff() then return coalesce(new, old); end if;
  v_user_id := coalesce(new.user_id, old.user_id);
  v_entity_id := coalesce(new.id, old.id);
  if tg_table_name = 'dossier_steps' then
    v_summary := 'Étape ' || coalesce(new.step_no::text,old.step_no::text) || ' mise à jour';
  elsif tg_table_name = 'document_reviews' then
    v_summary := 'Statut documentaire mis à jour';
  elsif tg_table_name = 'document_requests' then
    v_summary := 'Demande de document mise à jour';
  elsif tg_table_name = 'advisor_notes' then
    v_summary := 'Note interne ajoutée';
  elsif tg_table_name = 'support_tickets' then
    v_summary := 'Ticket support mis à jour';
  elsif tg_table_name = 'support_ticket_messages' then
    select t.user_id into v_user_id from public.support_tickets t where t.id = coalesce(new.ticket_id,old.ticket_id);
    v_entity_id := coalesce(new.ticket_id,old.ticket_id);
    v_summary := 'Message ajouté au ticket';
    v_action := 'message';
  else
    v_summary := 'Mise à jour';
  end if;
  if v_user_id is not null then
    insert into public.hevae_activity_log(user_id,actor_id,entity_type,entity_id,action,summary,metadata)
    values (v_user_id,(select auth.uid()),tg_table_name,v_entity_id,v_action,v_summary,jsonb_build_object('source','trigger'));
  end if;
  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_hevae_activity_dossier_steps on public.dossier_steps;
create trigger trg_hevae_activity_dossier_steps after insert or update on public.dossier_steps for each row execute function public.hevae_activity_trigger();
drop trigger if exists trg_hevae_activity_document_reviews on public.document_reviews;
create trigger trg_hevae_activity_document_reviews after insert or update on public.document_reviews for each row execute function public.hevae_activity_trigger();
drop trigger if exists trg_hevae_activity_document_requests on public.document_requests;
create trigger trg_hevae_activity_document_requests after insert or update on public.document_requests for each row execute function public.hevae_activity_trigger();
drop trigger if exists trg_hevae_activity_advisor_notes on public.advisor_notes;
create trigger trg_hevae_activity_advisor_notes after insert or update on public.advisor_notes for each row execute function public.hevae_activity_trigger();
drop trigger if exists trg_hevae_activity_support_tickets on public.support_tickets;
create trigger trg_hevae_activity_support_tickets after insert or update on public.support_tickets for each row execute function public.hevae_activity_trigger();
drop trigger if exists trg_hevae_activity_support_messages on public.support_ticket_messages;
create trigger trg_hevae_activity_support_messages after insert on public.support_ticket_messages for each row execute function public.hevae_activity_trigger();

-- Track staff-side profile edits as part of the 360 history. Student self-edits are not logged here.
drop trigger if exists trg_hevae_activity_student_profiles on public.student_profiles;
create trigger trg_hevae_activity_student_profiles
after insert or update on public.student_profiles
for each row execute function public.hevae_activity_trigger();
