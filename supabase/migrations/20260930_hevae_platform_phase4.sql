-- HEVAE ML — Phase 4: robust staff session check
-- Run after Phase 2 and Phase 3.
-- This does not disable RLS. It exposes only the authenticated caller's staff row.

create or replace function public.get_my_staff_profile()
returns table (
  user_id uuid,
  role text,
  display_name text,
  active boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.user_id, s.role, s.display_name, s.active
  from public.hevae_staff s
  where s.user_id = (select auth.uid())
    and s.active = true;
$$;

revoke execute on function public.get_my_staff_profile() from public, anon;
grant execute on function public.get_my_staff_profile() to authenticated;
