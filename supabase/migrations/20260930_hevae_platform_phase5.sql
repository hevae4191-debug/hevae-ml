-- HEVAE ML — Phase 5: refresh PostgREST + explicit API access
-- Safe to run after Phases 2, 3 and 4. Does not disable RLS.

GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT ON TABLE public.hevae_staff TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_staff_profile() TO authenticated;
NOTIFY pgrst, 'reload schema';
