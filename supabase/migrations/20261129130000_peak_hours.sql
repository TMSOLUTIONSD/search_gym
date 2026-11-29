-- Average occupancy per zone, ISO weekday and local hour over the last N weeks.
-- One row per (zone, weekday) with a 24-slot array (null where there is no
-- data), so gaps never break the chart. Service role only (used server-side).
create or replace function public.peak_hours(p_gym_id uuid, p_weeks int default 4)
returns table (zone_id uuid, isodow int, hourly numeric[])
language sql
stable
set search_path = ''
as $$
  with g as (
    select id, timezone from public.gyms where id = p_gym_id
  ),
  agg as (
    select
      r.zone_id,
      extract(isodow from r.ts at time zone g.timezone)::int as dow,
      extract(hour from r.ts at time zone g.timezone)::int as h,
      round(avg(r.occupancy_pct), 1) as avg_pct
    from public.zone_readings r
    join public.zones z on z.id = r.zone_id
    join g on g.id = z.gym_id
    where r.ts >= now() - make_interval(weeks => p_weeks)
    group by 1, 2, 3
  )
  select z.id, d.dow, array_agg(a.avg_pct order by h.h)
  from public.zones z
  cross join generate_series(1, 7) as d(dow)
  cross join generate_series(0, 23) as h(h)
  left join agg a on a.zone_id = z.id and a.dow = d.dow and a.h = h.h
  where z.gym_id = p_gym_id
  group by z.id, d.dow;
$$;
revoke all on function public.peak_hours(uuid, int) from public, anon, authenticated;
grant execute on function public.peak_hours(uuid, int) to service_role;
