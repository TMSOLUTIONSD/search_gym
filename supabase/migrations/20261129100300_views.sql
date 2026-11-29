-- Read models. These views expose internal columns (capacity), so they are
-- reachable only with the service role (the Next.js server), never by anon.

create extension if not exists unaccent with schema extensions;

-- Latest reading of every zone plus the value to display: the mean of the
-- readings inside the last 5-minute window ending at the latest reading.
create or replace view public.zone_status as
select
  z.id                as zone_id,
  z.gym_id,
  z.name,
  z.kind,
  z.sort_order,
  z.capacity,
  z.threshold_yellow,
  z.threshold_red,
  last.ts             as last_ts,
  last.level          as level,
  round(win.avg_pct, 1) as display_pct,
  (last.ts is null or last.ts < now() - interval '15 minutes') as is_stale
from public.zones z
left join lateral (
  select r.ts, r.level from public.zone_readings r
  where r.zone_id = z.id
  order by r.ts desc
  limit 1
) last on true
left join lateral (
  select avg(r.occupancy_pct) as avg_pct from public.zone_readings r
  where r.zone_id = z.id
    and r.ts > last.ts - interval '5 minutes'
    and r.ts <= last.ts
) win on true;

-- Overall gym level: capacity-weighted mean of the non-stale zones, with the
-- default thresholds. Mirrors computeGymStatus() in src/lib/levels.ts.
create or replace view public.gym_status as
with agg as (
  select
    g.id as gym_id,
    sum(zs.display_pct * zs.capacity) filter (where not zs.is_stale)
      / nullif(sum(zs.capacity) filter (where not zs.is_stale), 0) as pct,
    max(zs.last_ts) as last_ts,
    count(zs.zone_id) as zone_count
  from public.gyms g
  left join public.zone_status zs on zs.gym_id = g.id
  group by g.id
)
select
  gym_id,
  round(pct, 1) as pct,
  case
    when pct is null then 'stale'
    when pct >= 70 then 'red'
    when pct >= 31 then 'yellow'
    else 'green'
  end as level,
  last_ts,
  zone_count
from agg;

revoke all on public.zone_status, public.gym_status from anon, authenticated;
grant select on public.zone_status, public.gym_status to service_role;

-- Geo + text search over active gyms that have data.
create or replace function public.search_gyms(
  q         text default null,
  lat       double precision default null,
  lng       double precision default null,
  radius_m  double precision default null
)
returns table (
  id uuid, slug text, name text, address text, city text, district text,
  lat double precision, lng double precision, distance_m double precision
)
language sql
stable
set search_path = ''
as $$
  with origin as (
    select case when lat is not null and lng is not null
      then extensions.st_setsrid(extensions.st_makepoint(lng, lat), 4326)::extensions.geography
    end as p
  )
  select
    g.id, g.slug, g.name, g.address, g.city, g.district,
    extensions.st_y(g.location::extensions.geometry) as lat,
    extensions.st_x(g.location::extensions.geometry) as lng,
    case when o.p is not null then extensions.st_distance(g.location, o.p) end as distance_m
  from public.gyms g
  cross join origin o
  where g.is_active
    and exists (
      select 1 from public.zones z
      join public.zone_readings r on r.zone_id = z.id
      where z.gym_id = g.id
    )
    and (
      q is null or q = '' or
      extensions.unaccent(lower(g.name || ' ' || g.district || ' ' || g.city))
        like '%' || extensions.unaccent(lower(q)) || '%'
    )
    and (
      radius_m is null or o.p is null or extensions.st_dwithin(g.location, o.p, radius_m)
    )
  order by distance_m nulls last, g.name;
$$;
revoke all on function public.search_gyms from public, anon, authenticated;
grant execute on function public.search_gyms to service_role;

-- Realtime: push new readings to subscribed browsers.
alter publication supabase_realtime add table public.zone_readings;
