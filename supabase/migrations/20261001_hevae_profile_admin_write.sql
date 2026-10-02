-- HEVAE — Phase 8: allow authorized staff to create missing profile mirror rows.
-- Safe/additive: RLS remains enabled and students can still only create their own profile.

drop policy if exists student_profiles_staff_insert on public.student_profiles;
create policy student_profiles_staff_insert
  on public.student_profiles for insert
  to authenticated
  with check (public.is_hevae_staff());

grant insert on table public.student_profiles to authenticated;

notify pgrst, 'reload schema';
