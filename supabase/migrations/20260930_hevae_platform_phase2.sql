-- HEVAE ML — Phase 2 platform migration
-- Scope: 9 persisted dossier steps, advisor back-office, support tickets,
-- document reviews/requests, advisor notes, and private student avatars.
-- IMPORTANT: this migration does not disable RLS and does not expose any service key.

create extension if not exists pgcrypto;

/* ============================================================
   1) STAFF / RBAC
   ============================================================ */
create table if not exists public.hevae_staff (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'advisor' check (role in ('advisor','admin')),
  display_name text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists hevae_staff_active_idx
  on public.hevae_staff(active, role);

alter table public.hevae_staff enable row level security;

drop policy if exists hevae_staff_self_select on public.hevae_staff;
create policy hevae_staff_self_select
  on public.hevae_staff for select
  to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.is_hevae_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.hevae_staff s
    where s.user_id = (select auth.uid())
      and s.active = true
  );
$$;

create or replace function public.is_hevae_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.hevae_staff s
    where s.user_id = (select auth.uid())
      and s.active = true
      and s.role = 'admin'
  );
$$;

/* ============================================================
   2) STUDENT PROFILE MIRROR
   Keeps editable profile data outside auth.users while avatar_path
   remains a client-editable Auth metadata field for compatibility.
   ============================================================ */
create table if not exists public.student_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  phone text,
  field text,
  level text,
  country text,
  university_city text,
  avatar_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists student_profiles_field_idx
  on public.student_profiles(field);

alter table public.student_profiles enable row level security;

drop policy if exists student_profiles_self_select on public.student_profiles;
create policy student_profiles_self_select
  on public.student_profiles for select
  to authenticated
  using (user_id = (select auth.uid()) or public.is_hevae_staff());

drop policy if exists student_profiles_self_insert on public.student_profiles;
create policy student_profiles_self_insert
  on public.student_profiles for insert
  to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists student_profiles_self_update on public.student_profiles;
create policy student_profiles_self_update
  on public.student_profiles for update
  to authenticated
  using (user_id = (select auth.uid()) or public.is_hevae_staff())
  with check (user_id = (select auth.uid()) or public.is_hevae_staff());

/* ============================================================
   3) 9 PERSISTED DOSSIER STEPS
   ============================================================ */
create table if not exists public.dossier_steps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  step_no integer not null check (step_no between 1 and 9),
  step_key text not null,
  title text not null,
  status text not null default 'pending' check (status in ('pending','current','completed','blocked')),
  next_action text,
  due_date date,
  notes text,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, step_no)
);

create index if not exists dossier_steps_user_order_idx
  on public.dossier_steps(user_id, step_no);

create index if not exists dossier_steps_current_idx
  on public.dossier_steps(user_id, status);

alter table public.dossier_steps enable row level security;

drop policy if exists dossier_steps_student_select on public.dossier_steps;
create policy dossier_steps_student_select
  on public.dossier_steps for select
  to authenticated
  using (user_id = (select auth.uid()) or public.is_hevae_staff());

drop policy if exists dossier_steps_staff_insert on public.dossier_steps;
create policy dossier_steps_staff_insert
  on public.dossier_steps for insert
  to authenticated
  with check (public.is_hevae_staff());

drop policy if exists dossier_steps_staff_update on public.dossier_steps;
create policy dossier_steps_staff_update
  on public.dossier_steps for update
  to authenticated
  using (public.is_hevae_staff())
  with check (public.is_hevae_staff());

create or replace function public.hevae_stage_catalog()
returns table(step_no integer, step_key text, title text)
language sql
immutable
as $$
  values
    (1, 'orientation', 'Orientation'),
    (2, 'filiere', 'Choix de filière'),
    (3, 'dossier', 'Préparation du dossier'),
    (4, 'admission', 'Admission'),
    (5, 'visa', 'Visa & formalités'),
    (6, 'pre_depart', 'Préparation du voyage'),
    (7, 'depart', 'Départ'),
    (8, 'arrivee', 'Arrivée en Russie'),
    (9, 'installation', 'Installation');
$$;

create or replace function public.hevae_legacy_to_9_step(p_step integer)
returns integer
language sql
immutable
as $$
  select case
    when p_step is null or p_step < 1 then 1
    when p_step = 1 then 1
    when p_step in (2,3) then 3
    when p_step = 4 then 5
    when p_step = 5 then 6
    when p_step = 6 then 8
    else least(greatest(p_step,1),9)
  end;
$$;

create or replace function public.seed_hevae_dossier_steps(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  mapped_step integer;
begin
  if not exists (select 1 from public.dossiers d where d.user_id = p_user_id) then
    return;
  end if;

  select public.hevae_legacy_to_9_step(d.current_step)
    into mapped_step
  from public.dossiers d
  where d.user_id = p_user_id
  limit 1;

  insert into public.dossier_steps
    (user_id, step_no, step_key, title, status, next_action, started_at)
  select
    p_user_id,
    c.step_no,
    c.step_key,
    c.title,
    case
      when c.step_no < mapped_step then 'completed'
      when c.step_no = mapped_step then 'current'
      else 'pending'
    end,
    case when c.step_no = mapped_step then (select d.next_action from public.dossiers d where d.user_id = p_user_id limit 1) else null end,
    case when c.step_no <= mapped_step then now() else null end
  from public.hevae_stage_catalog() c
  on conflict (user_id, step_no) do nothing;
end;
$$;

create or replace function public.sync_hevae_dossier_steps_from_current()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  mapped_step integer;
begin
  mapped_step := public.hevae_legacy_to_9_step(NEW.current_step);

  insert into public.dossier_steps (user_id, step_no, step_key, title)
  select NEW.user_id, c.step_no, c.step_key, c.title
  from public.hevae_stage_catalog() c
  on conflict (user_id, step_no) do nothing;

  update public.dossier_steps ds
  set
    status = case
      when ds.step_no < mapped_step then 'completed'
      when ds.step_no = mapped_step then 'current'
      else 'pending'
    end,
    next_action = case when ds.step_no = mapped_step then NEW.next_action else ds.next_action end,
    started_at = case
      when ds.step_no <= mapped_step and ds.started_at is null then now()
      else ds.started_at
    end,
    completed_at = case
      when ds.step_no < mapped_step and ds.completed_at is null then now()
      when ds.step_no >= mapped_step then null
      else ds.completed_at
    end,
    updated_at = now()
  where ds.user_id = NEW.user_id;

  return NEW;
end;
$$;

-- Existing/current dossiers: convert only legacy 1–6 values.
update public.dossiers d
set current_step = public.hevae_legacy_to_9_step(d.current_step)
where coalesce(d.current_step, 1) between 1 and 6;

-- Backfill the nine persisted rows for existing dossiers.
insert into public.dossier_steps (user_id, step_no, step_key, title, status, next_action, started_at)
select
  d.user_id,
  c.step_no,
  c.step_key,
  c.title,
  case
    when c.step_no < public.hevae_legacy_to_9_step(d.current_step) then 'completed'
    when c.step_no = public.hevae_legacy_to_9_step(d.current_step) then 'current'
    else 'pending'
  end,
  case when c.step_no = public.hevae_legacy_to_9_step(d.current_step) then d.next_action else null end,
  case when c.step_no <= public.hevae_legacy_to_9_step(d.current_step) then now() else null end
from public.dossiers d
cross join public.hevae_stage_catalog() c
on conflict (user_id, step_no) do nothing;

drop trigger if exists trg_hevae_dossier_steps_insert on public.dossiers;
create trigger trg_hevae_dossier_steps_insert
after insert on public.dossiers
for each row
execute function public.sync_hevae_dossier_steps_from_current();

drop trigger if exists trg_hevae_dossier_steps_update on public.dossiers;
create trigger trg_hevae_dossier_steps_update
after update of current_step, next_action on public.dossiers
for each row
when (old.current_step is distinct from new.current_step or old.next_action is distinct from new.next_action)
execute function public.sync_hevae_dossier_steps_from_current();

create or replace function public.set_dossier_current_step(
  p_user_id uuid,
  p_step integer,
  p_next_action text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_hevae_staff() then
    raise exception 'not_authorized';
  end if;
  if p_step < 1 or p_step > 9 then
    raise exception 'invalid_step';
  end if;
  if not exists (select 1 from public.dossiers d where d.user_id = p_user_id) then
    raise exception 'dossier_not_found';
  end if;

  update public.dossiers
  set current_step = p_step,
      next_action = p_next_action
  where user_id = p_user_id;

  insert into public.dossier_steps (user_id, step_no, step_key, title)
  select p_user_id, c.step_no, c.step_key, c.title
  from public.hevae_stage_catalog() c
  on conflict (user_id, step_no) do nothing;

  update public.dossier_steps ds
  set
    status = case
      when ds.step_no < p_step then 'completed'
      when ds.step_no = p_step then 'current'
      else 'pending'
    end,
    next_action = case when ds.step_no = p_step then p_next_action else ds.next_action end,
    started_at = case
      when ds.step_no <= p_step and ds.started_at is null then now()
      else ds.started_at
    end,
    completed_at = case
      when ds.step_no < p_step and ds.completed_at is null then now()
      when ds.step_no >= p_step then null
      else ds.completed_at
    end,
    updated_at = now()
  where ds.user_id = p_user_id;

  return true;
end;
$$;

/* ============================================================
   4) DOCUMENT REVIEWS + DOCUMENT REQUESTS
   Storage files remain in the existing `documents` bucket.
   These tables hold workflow/review state without rewriting Storage metadata.
   ============================================================ */
create table if not exists public.document_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  path text not null,
  status text not null default 'pending_review' check (status in ('requested','pending_review','in_review','validated','needs_correction')),
  reviewer_note text,
  reviewer_id uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, path)
);

create index if not exists document_reviews_user_idx on public.document_reviews(user_id);

alter table public.document_reviews enable row level security;

drop policy if exists document_reviews_student_select on public.document_reviews;
create policy document_reviews_student_select
  on public.document_reviews for select
  to authenticated
  using (user_id = (select auth.uid()) or public.is_hevae_staff());

drop policy if exists document_reviews_staff_insert on public.document_reviews;
create policy document_reviews_staff_insert
  on public.document_reviews for insert
  to authenticated
  with check (public.is_hevae_staff() and reviewer_id = (select auth.uid()));

drop policy if exists document_reviews_staff_update on public.document_reviews;
create policy document_reviews_staff_update
  on public.document_reviews for update
  to authenticated
  using (public.is_hevae_staff())
  with check (public.is_hevae_staff());

create table if not exists public.document_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text,
  status text not null default 'pending' check (status in ('pending','fulfilled','cancelled')),
  due_date date,
  requested_by uuid not null references auth.users(id) on delete restrict,
  fulfilled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists document_requests_user_idx
  on public.document_requests(user_id, status, created_at desc);

alter table public.document_requests enable row level security;

drop policy if exists document_requests_student_select on public.document_requests;
create policy document_requests_student_select
  on public.document_requests for select
  to authenticated
  using (user_id = (select auth.uid()) or public.is_hevae_staff());

drop policy if exists document_requests_staff_insert on public.document_requests;
create policy document_requests_staff_insert
  on public.document_requests for insert
  to authenticated
  with check (public.is_hevae_staff() and requested_by = (select auth.uid()));

drop policy if exists document_requests_staff_update on public.document_requests;
create policy document_requests_staff_update
  on public.document_requests for update
  to authenticated
  using (public.is_hevae_staff())
  with check (public.is_hevae_staff());

/* ============================================================
   5) SUPPORT TICKETS
   ============================================================ */
create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject text not null,
  category text not null default 'other' check (category in ('dossier','document','visa','travel','account','other')),
  priority text not null default 'normal' check (priority in ('normal','urgent')),
  status text not null default 'open' check (status in ('open','in_progress','waiting_student','resolved','closed')),
  assigned_to uuid references public.hevae_staff(user_id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  closed_at timestamptz
);

create index if not exists support_tickets_user_idx
  on public.support_tickets(user_id, updated_at desc);
create index if not exists support_tickets_status_idx
  on public.support_tickets(status, priority, updated_at desc);

alter table public.support_tickets enable row level security;

drop policy if exists support_tickets_student_select on public.support_tickets;
create policy support_tickets_student_select
  on public.support_tickets for select
  to authenticated
  using (user_id = (select auth.uid()) or public.is_hevae_staff());

drop policy if exists support_tickets_student_insert on public.support_tickets;
create policy support_tickets_student_insert
  on public.support_tickets for insert
  to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists support_tickets_staff_update on public.support_tickets;
create policy support_tickets_staff_update
  on public.support_tickets for update
  to authenticated
  using (public.is_hevae_staff())
  with check (public.is_hevae_staff());

create table if not exists public.support_ticket_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  sender_role text not null check (sender_role in ('student','advisor')),
  body text not null check (length(trim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);

create index if not exists support_ticket_messages_ticket_idx
  on public.support_ticket_messages(ticket_id, created_at);

alter table public.support_ticket_messages enable row level security;

drop policy if exists support_ticket_messages_select on public.support_ticket_messages;
create policy support_ticket_messages_select
  on public.support_ticket_messages for select
  to authenticated
  using (
    public.is_hevae_staff()
    or exists (
      select 1 from public.support_tickets t
      where t.id = support_ticket_messages.ticket_id
        and t.user_id = (select auth.uid())
    )
  );

drop policy if exists support_ticket_messages_student_insert on public.support_ticket_messages;
create policy support_ticket_messages_student_insert
  on public.support_ticket_messages for insert
  to authenticated
  with check (
    sender_id = (select auth.uid())
    and sender_role = 'student'
    and exists (
      select 1 from public.support_tickets t
      where t.id = support_ticket_messages.ticket_id
        and t.user_id = (select auth.uid())
    )
  );

drop policy if exists support_ticket_messages_staff_insert on public.support_ticket_messages;
create policy support_ticket_messages_staff_insert
  on public.support_ticket_messages for insert
  to authenticated
  with check (
    public.is_hevae_staff()
    and sender_id = (select auth.uid())
    and sender_role = 'advisor'
  );

create or replace function public.hevae_touch_ticket()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.support_tickets
  set updated_at = now(),
      last_message_at = new.created_at,
      status = case
        when new.sender_role = 'student' and status = 'waiting_student' then 'in_progress'
        else status
      end
  where id = new.ticket_id;
  return new;
end;
$$;

drop trigger if exists trg_hevae_touch_ticket on public.support_ticket_messages;
create trigger trg_hevae_touch_ticket
after insert on public.support_ticket_messages
for each row execute function public.hevae_touch_ticket();

create or replace function public.create_support_ticket(
  p_subject text,
  p_category text,
  p_message text,
  p_priority text default 'normal'
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_ticket_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'not_authenticated';
  end if;
  if length(trim(coalesce(p_subject,''))) < 3 then
    raise exception 'invalid_subject';
  end if;
  if length(trim(coalesce(p_message,''))) < 1 then
    raise exception 'invalid_message';
  end if;
  if p_category not in ('dossier','document','visa','travel','account','other') then
    raise exception 'invalid_category';
  end if;
  if p_priority not in ('normal','urgent') then
    raise exception 'invalid_priority';
  end if;

  insert into public.support_tickets(user_id, subject, category, priority)
  values ((select auth.uid()), trim(p_subject), p_category, p_priority)
  returning id into v_ticket_id;

  insert into public.support_ticket_messages(ticket_id, sender_id, sender_role, body)
  values (v_ticket_id, (select auth.uid()), 'student', trim(p_message));

  return v_ticket_id;
end;
$$;

/* ============================================================
   6) ADVISOR INTERNAL NOTES
   ============================================================ */
create table if not exists public.advisor_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete restrict,
  content text not null check (length(trim(content)) between 1 and 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists advisor_notes_user_idx
  on public.advisor_notes(user_id, created_at desc);

alter table public.advisor_notes enable row level security;

drop policy if exists advisor_notes_staff_select on public.advisor_notes;
create policy advisor_notes_staff_select
  on public.advisor_notes for select
  to authenticated
  using (public.is_hevae_staff());

drop policy if exists advisor_notes_staff_insert on public.advisor_notes;
create policy advisor_notes_staff_insert
  on public.advisor_notes for insert
  to authenticated
  with check (public.is_hevae_staff() and author_id = (select auth.uid()));

/* ============================================================
   7) UPDATED-AT TRIGGERS
   ============================================================ */
create or replace function public.hevae_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_hevae_staff_updated_at on public.hevae_staff;
create trigger trg_hevae_staff_updated_at before update on public.hevae_staff
for each row execute function public.hevae_set_updated_at();

drop trigger if exists trg_student_profiles_updated_at on public.student_profiles;
create trigger trg_student_profiles_updated_at before update on public.student_profiles
for each row execute function public.hevae_set_updated_at();

drop trigger if exists trg_dossier_steps_updated_at on public.dossier_steps;
create trigger trg_dossier_steps_updated_at before update on public.dossier_steps
for each row execute function public.hevae_set_updated_at();

drop trigger if exists trg_document_reviews_updated_at on public.document_reviews;
create trigger trg_document_reviews_updated_at before update on public.document_reviews
for each row execute function public.hevae_set_updated_at();

drop trigger if exists trg_document_requests_updated_at on public.document_requests;
create trigger trg_document_requests_updated_at before update on public.document_requests
for each row execute function public.hevae_set_updated_at();

drop trigger if exists trg_support_tickets_updated_at on public.support_tickets;
create trigger trg_support_tickets_updated_at before update on public.support_tickets
for each row execute function public.hevae_set_updated_at();

drop trigger if exists trg_advisor_notes_updated_at on public.advisor_notes;
create trigger trg_advisor_notes_updated_at before update on public.advisor_notes
for each row execute function public.hevae_set_updated_at();

/* ============================================================
   8) BACKFILL PROFILE MIRROR FROM THE EXISTING DOSSIERS
   ============================================================ */
insert into public.student_profiles(user_id, full_name, field, country)
select d.user_id, d.full_name, d.filiere, 'Mali'
from public.dossiers d
where d.user_id is not null
on conflict (user_id) do update
set full_name = coalesce(excluded.full_name, public.student_profiles.full_name),
    field = coalesce(excluded.field, public.student_profiles.field),
    country = coalesce(public.student_profiles.country, 'Mali');

/* ============================================================
   9) EXISTING DOSSIERS / NOTIFICATIONS: STAFF POLICIES
   These policies are additive; RLS is never disabled here.
   ============================================================ */
drop policy if exists hevae_staff_select_dossiers on public.dossiers;
create policy hevae_staff_select_dossiers
  on public.dossiers for select
  to authenticated
  using (public.is_hevae_staff());

drop policy if exists hevae_staff_update_dossiers on public.dossiers;
create policy hevae_staff_update_dossiers
  on public.dossiers for update
  to authenticated
  using (public.is_hevae_staff())
  with check (public.is_hevae_staff());

drop policy if exists hevae_staff_select_notifications on public.notifications;
create policy hevae_staff_select_notifications
  on public.notifications for select
  to authenticated
  using (public.is_hevae_staff() or user_id = (select auth.uid()));

drop policy if exists hevae_staff_insert_notifications on public.notifications;
create policy hevae_staff_insert_notifications
  on public.notifications for insert
  to authenticated
  with check (public.is_hevae_staff());

/* ============================================================
   10) STORAGE POLICIES
   A private bucket named `profile-avatars` must be created in the
   Supabase Dashboard (Storage > New bucket). Do not make it public.
   The existing `documents` bucket is left untouched except for advisor
   SELECT access so the back office can list/download student files.
   ============================================================ */
drop policy if exists hevae_student_avatar_select on storage.objects;
create policy hevae_student_avatar_select
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'profile-avatars'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or public.is_hevae_staff()
    )
  );

drop policy if exists hevae_student_avatar_insert on storage.objects;
create policy hevae_student_avatar_insert
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'profile-avatars'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or public.is_hevae_staff()
    )
  );

drop policy if exists hevae_student_avatar_update on storage.objects;
create policy hevae_student_avatar_update
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'profile-avatars'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or public.is_hevae_staff()
    )
  )
  with check (
    bucket_id = 'profile-avatars'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or public.is_hevae_staff()
    )
  );

drop policy if exists hevae_student_avatar_delete on storage.objects;
create policy hevae_student_avatar_delete
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'profile-avatars'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or public.is_hevae_staff()
    )
  );

drop policy if exists hevae_staff_documents_select on storage.objects;
create policy hevae_staff_documents_select
  on storage.objects for select
  to authenticated
  using (bucket_id = 'documents' and public.is_hevae_staff());

/* ============================================================
   SETUP NOTE
   ============================================================
   1. Create a PRIVATE Storage bucket named `profile-avatars`.
      Recommended limit: 2 MB; allowed MIME types: image/jpeg, image/png,
      image/webp.
   2. Add the UUID of each counselor/admin from Authentication > Users to
      public.hevae_staff. Example (replace values before running):
      -- insert into public.hevae_staff(user_id, role, display_name)
      -- values ('UUID_AUTH_USER', 'advisor', 'Nom du conseiller');
   3. Do not put a service_role key, SMTP secret, or private key in the site.
*/

-- Hardening: this helper is intended for triggers/backfill only, not direct client calls.
revoke execute on function public.seed_hevae_dossier_steps(uuid) from public, anon, authenticated;
