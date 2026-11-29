-- Plain lat/lng columns derived from `location`, convenient for the API/UI.
alter table public.gyms
  add column lat double precision generated always as (extensions.st_y(location::extensions.geometry)) stored,
  add column lng double precision generated always as (extensions.st_x(location::extensions.geometry)) stored;
grant select (lat, lng) on public.gyms to anon, authenticated;
