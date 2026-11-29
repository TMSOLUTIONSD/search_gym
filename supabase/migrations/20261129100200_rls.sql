-- Row Level Security. Public (anon) users can read active gyms, the public
-- columns of zones, and the public columns of readings. Writes require the
-- service role (server) or an admin user.

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admins a where a.user_id = (select auth.uid()));
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

alter table public.gyms          enable row level security;
alter table public.cameras       enable row level security;
alter table public.zones         enable row level security;
alter table public.data_sources  enable row level security;
alter table public.zone_readings enable row level security;
alter table public.admins        enable row level security;
alter table public.job_locks     enable row level security;

-- gyms
create policy "public reads active gyms" on public.gyms
  for select to anon, authenticated using (is_active or (select public.is_admin()));
create policy "admins write gyms" on public.gyms
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- cameras: internal configuration, admins only
create policy "admins manage cameras" on public.cameras
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- zones: rows of active gyms are public, but only non-internal columns
create policy "public reads zones of active gyms" on public.zones
  for select to anon, authenticated
  using (exists (select 1 from public.gyms g where g.id = gym_id and g.is_active) or (select public.is_admin()));
create policy "admins write zones" on public.zones
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- data_sources: admins only
create policy "admins manage data sources" on public.data_sources
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- zone_readings: public read for active gyms (public columns only)
create policy "public reads readings of active gyms" on public.zone_readings
  for select to anon, authenticated
  using (exists (
    select 1 from public.zones z join public.gyms g on g.id = z.gym_id
    where z.id = zone_id and g.is_active
  ));
create policy "admins write readings" on public.zone_readings
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- admins: a user can see whether they are an admin
create policy "user reads own admin row" on public.admins
  for select to authenticated using (user_id = (select auth.uid()));

-- job_locks: service role only (no policies)

-- ── Column-level privileges ────────────────────────────────────────────────
-- Hide internal configuration (polygon, camera, capacity, correction factor)
-- and raw counts from the public API. Admins go through the service role in
-- server actions, so `authenticated` gets the same public column set.
revoke select on public.zones from anon, authenticated;
grant select (id, gym_id, name, kind, sort_order, threshold_yellow, threshold_red)
  on public.zones to anon, authenticated;

revoke select on public.zone_readings from anon, authenticated;
grant select (id, zone_id, ts, occupancy_pct, level, confidence)
  on public.zone_readings to anon, authenticated;

revoke all on public.cameras, public.data_sources, public.job_locks from anon;
revoke all on public.admins from anon;
revoke insert, update, delete on public.gyms, public.zones, public.zone_readings from anon;
