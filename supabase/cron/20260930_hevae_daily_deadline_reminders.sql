-- Run only after enabling Supabase Cron / pg_cron.
-- Daily at 07:00 UTC.
select cron.schedule(
  'hevae-daily-deadline-reminders',
  '0 7 * * *',
  $$ select public.hevae_create_deadline_notifications(); $$
);
