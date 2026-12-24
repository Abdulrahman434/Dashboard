-- Switches on the reading of O-sense by the server (patients_read in patients.sql), every 20 seconds, whether a
-- dashboard is open or not. Run once in the Supabase SQL editor, after patients.sql; safe to run again.
-- To stop it: select cron.unschedule('careinn-read-patients');
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule('careinn-read-patients', '20 seconds', $$select public.patients_read()$$);
-- pg_cron notes every run: keep two days of this job's.
select cron.schedule('careinn-read-patients-log', '15 1 * * *',
  $$delete from cron.job_run_details where end_time < now() - interval '2 days' and jobid in (select jobid from cron.job where jobname = 'careinn-read-patients')$$);
