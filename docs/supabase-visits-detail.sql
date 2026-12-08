-- Run once in the Supabase SQL editor (CareInn POC project).
-- 1) Visit details for the admin portal's Web Visitors page.
--    The IP is masked (last two parts hidden) because the anon key is public.
create or replace function public.visit_recent(days int default 30, lim int default 200)
returns json language sql security definer set search_path = public as $$
  select coalesce(json_agg(r), '[]'::json) from (
    select at, source, path, referrer, ua, lang, tz, screen,
           coalesce(country, 'Unknown') as country, coalesce(city, '') as city, coalesce(org, '') as network,
           case when ip ~ '^\d+\.\d+\.\d+\.\d+$' then regexp_replace(ip, '^(\d+\.\d+)\.\d+\.\d+$', '\1.x.x')
                when ip is not null then split_part(ip, ':', 1) || ':' || split_part(ip, ':', 2) || ':…'
           end as ip_masked
    from visits
    where at > now() - make_interval(days => days)
    order by at desc
    limit lim
  ) r
$$;
grant execute on function public.visit_recent(int, int) to anon;

-- 2) Remove the remote-control test devices.
delete from public.devices where serial like 'CT-TEST-%';
