-- HEVAE ML — Phase 3 hardening / onboarding
-- Scope: private profile avatar bucket, counselor list visibility,
-- safer direct ticket insertion, and small production hardening.
-- Run after 20260930_hevae_platform_phase2.sql.

/* ============================================================
   1) PRIVATE PROFILE AVATAR BUCKET
   ============================================================ */
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'profile-avatars',
  'profile-avatars',
  false,
  2097152,
  array['image/jpeg','image/png','image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = 2097152,
    allowed_mime_types = excluded.allowed_mime_types;

/* ============================================================
   2) STAFF DIRECTORY
   Counselors must be able to see active counselors/admins so tickets
   can actually be assigned from the back office.
   ============================================================ */
drop policy if exists hevae_staff_self_select on public.hevae_staff;
drop policy if exists hevae_staff_directory_select on public.hevae_staff;
create policy hevae_staff_directory_select
  on public.hevae_staff for select
  to authenticated
  using (user_id = (select auth.uid()) or public.is_hevae_staff());

/* ============================================================
   3) STUDENT-DIRECT TICKET INSERT HARDENING
   Keep the table insert path compatible with existing clients, but do not
   let a student choose staff assignment or forge a closed/in-progress ticket.
   The preferred client path remains the create_support_ticket() RPC.
   ============================================================ */
drop policy if exists support_tickets_student_insert on public.support_tickets;
create policy support_tickets_student_insert
  on public.support_tickets for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and status = 'open'
    and assigned_to is null
    and closed_at is null
  );

/* ============================================================
   4) DO NOT ALLOW STUDENT REPLIES TO CLOSED TICKETS
   ============================================================ */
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
        and t.status <> 'closed'
    )
  );

/* ============================================================
   5) HELPER RPC EXECUTION BOUNDARIES
   ============================================================ */
revoke execute on function public.set_dossier_current_step(uuid, integer, text) from public, anon, authenticated;
grant execute on function public.set_dossier_current_step(uuid, integer, text) to authenticated;
revoke execute on function public.create_support_ticket(text, text, text, text) from public, anon;
grant execute on function public.create_support_ticket(text, text, text, text) to authenticated;

/* ============================================================
   6) EXPLICIT POSTGREST TABLE GRANTS
   RLS controls rows; PostgreSQL grants control table/API access.
   ============================================================ */
grant select on table public.hevae_staff to authenticated;
grant select, insert, update on table public.student_profiles to authenticated;
grant select, insert, update on table public.dossier_steps to authenticated;
grant select, insert, update on table public.document_reviews to authenticated;
grant select, insert, update on table public.document_requests to authenticated;
grant select, insert, update on table public.support_tickets to authenticated;
grant select, insert on table public.support_ticket_messages to authenticated;
grant select, insert on table public.advisor_notes to authenticated;
