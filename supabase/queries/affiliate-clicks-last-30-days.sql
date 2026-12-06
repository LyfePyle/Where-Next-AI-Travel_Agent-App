-- Book clicks by partner, trip type, and day for the last 30 days.
-- Save this in the Supabase SQL editor.

select
  (clicked_at at time zone 'America/Vancouver')::date as day,
  partner,
  coalesce(trip_type, 'unknown') as trip_type,
  count(*) as clicks
from public.affiliate_clicks
where clicked_at >= now() - interval '30 days'
group by 1, 2, 3
order by 1 desc, clicks desc;
