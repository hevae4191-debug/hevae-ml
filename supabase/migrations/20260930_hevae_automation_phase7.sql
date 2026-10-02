-- HEVAE — Phase 7: automated notifications, deadline reminders, document workflow
-- No secret/service key is required. Client-facing functions are restricted and validate auth.uid().

/* ============================================================
   1) Link fulfilled document requests to the uploaded path
   ============================================================ */
alter table public.document_requests
  add column if not exists fulfilled_path text;

create index if not exists document_requests_due_idx
  on public.document_requests(user_id, due_date)
  where due_date is not null and status = 'pending';

/* ============================================================
   2) Safe notification helper
   Uses only columns already consumed by the existing client:
   user_id, title, message, created_at.
   ============================================================ */
create or replace function public.hevae_notify_once(
  p_user_id uuid,
  p_title text,
  p_message text,
  p_cooldown interval default interval '24 hours'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_user_id is null then
    return null;
  end if;

  if exists (
    select 1
    from public.notifications n
    where n.user_id = p_user_id
      and n.title = p_title
      and n.message = p_message
      and n.created_at >= now() - p_cooldown
  ) then
    return null;
  end if;

  insert into public.notifications(user_id, title, message)
  values (p_user_id, trim(p_title), trim(p_message))
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.hevae_notify_once(uuid,text,text,interval) from public, anon, authenticated;

/* ============================================================
   3) Student-side document registration
   Upload stays in existing Storage bucket; this function creates
   the workflow row and optionally fulfills a matching request.
   ============================================================ */
create or replace function public.hevae_register_document_upload(
  p_path text,
  p_request_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_review_id uuid;
begin
  if v_user is null then
    raise exception 'not_authenticated';
  end if;
  if p_path is null or length(trim(p_path)) < 3 then
    raise exception 'invalid_path';
  end if;
  if split_part(p_path, '/', 1) <> v_user::text then
    raise exception 'invalid_document_owner';
  end if;

  insert into public.document_reviews(user_id, path, status)
  values (v_user, trim(p_path), 'pending_review')
  on conflict (user_id, path) do update
    set status = case
      when public.document_reviews.status = 'validated' then public.document_reviews.status
      else 'pending_review'
    end,
    reviewer_note = case
      when public.document_reviews.status = 'validated' then public.document_reviews.reviewer_note
      else null
    end,
    reviewer_id = null,
    reviewed_at = null,
    updated_at = now()
  returning id into v_review_id;

  if p_request_id is not null then
    update public.document_requests
       set status = 'fulfilled',
           fulfilled_at = coalesce(fulfilled_at, now()),
           fulfilled_path = trim(p_path),
           updated_at = now()
     where id = p_request_id
       and user_id = v_user
       and status = 'pending';
  end if;

  return v_review_id;
end;
$$;

revoke all on function public.hevae_register_document_upload(text,uuid) from public, anon;
grant execute on function public.hevae_register_document_upload(text,uuid) to authenticated;

/* ============================================================
   4) Automatic notifications for dossier/document/support events
   ============================================================ */
create or replace function public.hevae_document_request_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_due text;
  v_title text;
  v_message text;
begin
  if tg_op = 'INSERT' then
    v_due := case when new.due_date is null then '' else ' Date limite : ' || to_char(new.due_date, 'DD/MM/YYYY') || '.' end;
    perform public.hevae_notify_once(
      new.user_id,
      'Document demandé · ' || left(new.title, 120),
      coalesce(nullif(trim(new.description), ''), 'HEVAE a demandé une pièce à ajouter à votre dossier.') || v_due,
      interval '1 hour'
    );
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status then
    if new.status = 'fulfilled' and new.fulfilled_path is null then
      perform public.hevae_notify_once(
        new.user_id,
        'Demande satisfaite · ' || left(new.title, 120),
        'La demande « ' || left(new.title, 120) || ' » a été marquée comme reçue par HEVAE.',
        interval '1 hour'
      );
    elsif new.status = 'cancelled' then
      perform public.hevae_notify_once(
        new.user_id,
        'Demande annulée · ' || left(new.title, 120),
        'La demande de document a été annulée par HEVAE.',
        interval '1 hour'
      );
    end if;
  elsif tg_op = 'UPDATE' and new.due_date is distinct from old.due_date and new.due_date is not null and new.status = 'pending' then
    perform public.hevae_notify_once(
      new.user_id,
      'Nouvelle échéance · ' || left(new.title, 120),
      'Une nouvelle date limite a été définie : ' || to_char(new.due_date, 'DD/MM/YYYY') || '.',
      interval '6 hours'
    );
  end if;
  return coalesce(new, old);
end;
$$;

create or replace function public.hevae_document_review_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := regexp_replace(coalesce(new.path, old.path), '^.*/', '');
begin
  if tg_op = 'INSERT' then
    perform public.hevae_notify_once(
      new.user_id,
      'Document reçu · ' || left(v_name, 120),
      'Votre document est bien enregistré et va être vérifié par HEVAE.',
      interval '1 hour'
    );
  elsif new.status is distinct from old.status then
    if new.status = 'in_review' then
      perform public.hevae_notify_once(new.user_id, 'Document en vérification · ' || left(v_name,120), 'Votre document est actuellement vérifié par HEVAE.', interval '1 hour');
    elsif new.status = 'validated' then
      perform public.hevae_notify_once(new.user_id, 'Document validé · ' || left(v_name,120), coalesce(nullif(trim(new.reviewer_note),''),'Votre document a été validé par HEVAE.'), interval '1 hour');
    elsif new.status = 'needs_correction' then
      perform public.hevae_notify_once(new.user_id, 'Document à corriger · ' || left(v_name,120), coalesce(nullif(trim(new.reviewer_note),''),'Une correction est nécessaire sur ce document. Consultez votre espace étudiant.'), interval '1 hour');
    end if;
  end if;
  return coalesce(new, old);
end;
$$;

create or replace function public.hevae_step_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.status = 'current' and old.status is distinct from 'current' then
      perform public.hevae_notify_once(
        new.user_id,
        'Parcours · ' || left(new.title, 120),
        coalesce(nullif(trim(new.next_action),''),'Votre prochaine étape est maintenant active.') || case when new.due_date is null then '' else ' Échéance : ' || to_char(new.due_date,'DD/MM/YYYY') || '.' end,
        interval '1 hour'
      );
    elsif new.due_date is distinct from old.due_date and new.due_date is not null and new.status in ('current','pending') then
      perform public.hevae_notify_once(
        new.user_id,
        'Échéance mise à jour · ' || left(new.title, 120),
        'Votre date limite est fixée au ' || to_char(new.due_date,'DD/MM/YYYY') || '.',
        interval '6 hours'
      );
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.hevae_support_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_student uuid;
  v_assignee uuid;
  v_subject text;
begin
  if tg_table_name = 'support_tickets' then
    if tg_op = 'INSERT' then
      perform public.hevae_notify_once(new.user_id, 'Demande support reçue', 'Votre demande « ' || left(new.subject, 140) || ' » a bien été enregistrée. HEVAE vous répondra depuis votre espace.', interval '1 hour');
    elsif tg_op = 'UPDATE' and new.status is distinct from old.status and new.status in ('resolved','closed') then
      perform public.hevae_notify_once(new.user_id, 'Ticket mis à jour', 'Votre demande « ' || left(new.subject, 140) || ' » a été marquée ' || case when new.status='resolved' then 'résolue' else 'fermée' end || '.', interval '1 hour');
    elsif tg_op = 'UPDATE' and new.assigned_to is distinct from old.assigned_to and new.assigned_to is not null then
      perform public.hevae_notify_once(new.assigned_to, 'Ticket attribué', 'Le ticket « ' || left(new.subject, 140) || ' » vous a été attribué.', interval '1 hour');
    end if;
  elsif tg_table_name = 'support_ticket_messages' and tg_op = 'INSERT' then
    select t.user_id, t.assigned_to, t.subject into v_student, v_assignee, v_subject
      from public.support_tickets t where t.id = new.ticket_id;
    if new.sender_role = 'advisor' then
      perform public.hevae_notify_once(v_student, 'Nouveau message HEVAE', 'Votre conseiller a répondu au ticket « ' || left(v_subject, 140) || ' ». Ouvrez votre espace support pour lire la réponse.', interval '15 minutes');
    elsif new.sender_role = 'student' and v_assignee is not null then
      perform public.hevae_notify_once(v_assignee, 'Réponse étudiant', 'L’étudiant a répondu au ticket « ' || left(v_subject, 140) || ' ».', interval '15 minutes');
    end if;
  end if;
  return coalesce(new, old);
end;
$$;

DROP TRIGGER IF EXISTS trg_hevae_auto_notify_document_request ON public.document_requests;
CREATE TRIGGER trg_hevae_auto_notify_document_request
AFTER INSERT OR UPDATE ON public.document_requests
FOR EACH ROW EXECUTE FUNCTION public.hevae_document_request_notification();

DROP TRIGGER IF EXISTS trg_hevae_auto_notify_document_review ON public.document_reviews;
CREATE TRIGGER trg_hevae_auto_notify_document_review
AFTER INSERT OR UPDATE ON public.document_reviews
FOR EACH ROW EXECUTE FUNCTION public.hevae_document_review_notification();

DROP TRIGGER IF EXISTS trg_hevae_auto_notify_step ON public.dossier_steps;
CREATE TRIGGER trg_hevae_auto_notify_step
AFTER UPDATE ON public.dossier_steps
FOR EACH ROW EXECUTE FUNCTION public.hevae_step_notification();

DROP TRIGGER IF EXISTS trg_hevae_auto_notify_ticket ON public.support_tickets;
CREATE TRIGGER trg_hevae_auto_notify_ticket
AFTER INSERT OR UPDATE ON public.support_tickets
FOR EACH ROW EXECUTE FUNCTION public.hevae_support_notification();

DROP TRIGGER IF EXISTS trg_hevae_auto_notify_ticket_message ON public.support_ticket_messages;
CREATE TRIGGER trg_hevae_auto_notify_ticket_message
AFTER INSERT ON public.support_ticket_messages
FOR EACH ROW EXECUTE FUNCTION public.hevae_support_notification();

/* ============================================================
   5) Daily deadline reminder function
   - today
   - tomorrow
   - overdue (at most once every 72h per exact reminder)
   ============================================================ */
create or replace function public.hevae_create_deadline_notifications()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer := 0;
  r record;
  v_title text;
  v_message text;
  v_inserted uuid;
begin
  for r in
    select ds.user_id, ds.id, 'step' as source_type, ds.title as item_title, ds.due_date, ds.next_action as detail
    from public.dossier_steps ds
    where ds.due_date is not null
      and ds.status in ('current','pending')
      and ds.due_date <= current_date + 1
    union all
    select dr.user_id, dr.id, 'document' as source_type, dr.title as item_title, dr.due_date, dr.description as detail
    from public.document_requests dr
    where dr.due_date is not null
      and dr.status = 'pending'
      and dr.due_date <= current_date + 1
  loop
    if r.due_date = current_date then
      v_title := 'Rappel · échéance aujourd’hui · ' || left(r.item_title, 100);
      v_message := case when r.source_type='document' then 'Votre pièce « ' || left(r.item_title, 120) || ' » arrive à échéance aujourd’hui.' else 'Votre étape « ' || left(r.item_title, 120) || ' » arrive à échéance aujourd’hui.' end;
      v_inserted := public.hevae_notify_once(r.user_id, v_title, v_message, interval '20 hours');
    elsif r.due_date = current_date + 1 then
      v_title := 'Rappel · échéance demain · ' || left(r.item_title, 100);
      v_message := case when r.source_type='document' then 'Votre pièce « ' || left(r.item_title, 120) || ' » arrive à échéance demain.' else 'Votre étape « ' || left(r.item_title, 120) || ' » arrive à échéance demain.' end;
      v_inserted := public.hevae_notify_once(r.user_id, v_title, v_message, interval '20 hours');
    elsif r.due_date < current_date then
      v_title := 'Rappel · échéance dépassée · ' || left(r.item_title, 100);
      v_message := case when r.source_type='document' then 'La date limite du document « ' || left(r.item_title, 120) || ' » est dépassée. Consultez votre espace ou contactez HEVAE.' else 'La date limite de l’étape « ' || left(r.item_title, 120) || ' » est dépassée. Consultez votre espace ou contactez HEVAE.' end;
      v_inserted := public.hevae_notify_once(r.user_id, v_title, v_message, interval '72 hours');
    end if;
    if v_inserted is not null then v_count := v_count + 1; end if;
  end loop;
  return v_count;
end;
$$;

revoke all on function public.hevae_create_deadline_notifications() from public, anon, authenticated;
