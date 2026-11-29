-- Explicit Data API grants (new projects do not auto-expose tables).
-- RLS policies still decide which ROWS each role sees; these grants decide
-- which TABLES/COLUMNS are reachable at all.

-- Server (service role): full access, bypasses RLS.
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Public read surface.
grant select on public.gyms to anon, authenticated;
grant select (id, gym_id, name, kind, sort_order, threshold_yellow, threshold_red)
  on public.zones to anon, authenticated;
grant select (id, zone_id, ts, occupancy_pct, level, confidence)
  on public.zone_readings to anon, authenticated;

-- Admin users (authenticated + is_admin() policies).
grant insert, update, delete on public.gyms, public.zones, public.cameras, public.data_sources
  to authenticated;
grant select on public.cameras to authenticated;
grant select on public.admins to authenticated;
