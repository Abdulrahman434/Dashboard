-- Runs refresh-apis every night. All sites are in UTC+3 or UTC+4 today, so 21:05 UTC is 00:05 in
-- Riyadh/Jeddah and 01:05 in Dubai; each site's "today" is still worked out in its own time zone.
-- Run once in the Supabase SQL editor after deploying the function. Replace <project-ref> and <service-role-key>.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'careinn-refresh-apis',
  '5 21 * * *',
  $$
  select net.http_post(
    url := 'https://<project-ref>.supabase.co/functions/v1/refresh-apis',
    headers := jsonb_build_object('Authorization', 'Bearer <service-role-key>', 'Content-Type', 'application/json'),
    body := '{}'::jsonb
  );
  $$
);
