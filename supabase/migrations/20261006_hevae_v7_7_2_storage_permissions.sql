begin;

-- HEVAE V7.7.x — Storage authorization hardening

/* ============================================================
   1) DOCUMENTS — admin = tous
                    advisor = étudiants affectés uniquement
   ============================================================ */

drop policy if exists "hevae_staff_documents_select"
on storage.objects;

create policy "hevae_staff_documents_select"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'documents'
  and (
    public.is_hevae_admin()
    or (
      public.is_hevae_advisor()
      and case
        when split_part(name, '/', 1) ~
          '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
        then public.hevae_can_access_student(
          split_part(name, '/', 1)::uuid
        )
        else false
      end
    )
  )
);

/* ============================================================
   2) AVATARS — lecture
   ============================================================ */

drop policy if exists "hevae_student_avatar_select"
on storage.objects;

create policy "hevae_student_avatar_select"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'profile-avatars'
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or public.is_hevae_admin()
    or (
      public.is_hevae_advisor()
      and case
        when split_part(name, '/', 1) ~
          '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
        then public.hevae_can_access_student(
          split_part(name, '/', 1)::uuid
        )
        else false
      end
    )
  )
);

/* ============================================================
   3) AVATARS — écriture
   étudiant = son propre dossier
   admin    = tous
   advisor  = aucun accès d'écriture
   ============================================================ */

drop policy if exists "hevae_student_avatar_insert"
on storage.objects;

create policy "hevae_student_avatar_insert"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'profile-avatars'
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or public.is_hevae_admin()
  )
);

drop policy if exists "hevae_student_avatar_update"
on storage.objects;

create policy "hevae_student_avatar_update"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'profile-avatars'
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or public.is_hevae_admin()
  )
)
with check (
  bucket_id = 'profile-avatars'
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or public.is_hevae_admin()
  )
);

drop policy if exists "hevae_student_avatar_delete"
on storage.objects;

create policy "hevae_student_avatar_delete"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'profile-avatars'
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or public.is_hevae_admin()
  )
);

commit;
