-- Core data model. See docs/architecture.md.

-- ── gyms ────────────────────────────────────────────────────────────────────
create table public.gyms (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name          text not null check (length(name) between 1 and 120),
  address       text not null,
  city          text not null,
  district      text not null,
  location      extensions.geography(Point, 4326) not null,
  timezone      text not null default 'Europe/Madrid',
  -- Opening hours per ISO weekday ("1" = Monday … "7" = Sunday) as
  -- ["HH:MM","HH:MM"] in the gym's local time, or null when closed.
  opening_hours jsonb not null default '{"1":["06:00","23:00"],"2":["06:00","23:00"],"3":["06:00","23:00"],"4":["06:00","23:00"],"5":["06:00","23:00"],"6":["09:00","21:00"],"7":["09:00","15:00"]}'::jsonb,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now()
);
create index gyms_location_idx on public.gyms using gist (location);

-- ── cameras ─────────────────────────────────────────────────────────────────
create table public.cameras (
  id                   uuid primary key default gen_random_uuid(),
  gym_id               uuid not null references public.gyms (id) on delete cascade,
  name                 text not null,
  -- Object path inside the private "camera-references" Storage bucket.
  reference_image_path text,
  width                int not null default 1280 check (width > 0),
  height               int not null default 720 check (height > 0),
  created_at           timestamptz not null default now(),
  -- Lets zones reference (camera, gym) so a zone can never point to a camera
  -- of another gym.
  unique (id, gym_id)
);
create index cameras_gym_idx on public.cameras (gym_id);

-- ── zones ───────────────────────────────────────────────────────────────────
create table public.zones (
  id                uuid primary key default gen_random_uuid(),
  gym_id            uuid not null references public.gyms (id) on delete cascade,
  -- Each zone is counted by exactly ONE camera (the one with the best angle),
  -- so the same person is never counted twice.
  camera_id         uuid not null,
  name              text not null,
  -- Drives the translated label in the UI and the simulator profile.
  kind              text not null default 'functional'
                    check (kind in ('chest_back','legs','arms','core_cardio','cardio','free_weights','functional','machines')),
  sort_order        int not null default 0,
  -- Polygon points normalised to [0,1] relative to the camera reference image.
  polygon           jsonb not null default '[]'::jsonb,
  color             text not null default '#16a34a',
  capacity          int not null check (capacity > 0),
  -- Compensates the share of the zone the camera cannot see (≥ 1 usually).
  correction_factor numeric not null default 1.0 check (correction_factor > 0 and correction_factor <= 5),
  threshold_yellow  int not null default 31,
  threshold_red     int not null default 70,
  created_at        timestamptz not null default now(),
  foreign key (camera_id, gym_id) references public.cameras (id, gym_id) on delete restrict,
  check (threshold_yellow between 1 and 99),
  check (threshold_red between 2 and 100),
  check (threshold_yellow < threshold_red),
  check (jsonb_typeof(polygon) = 'array')
);
create index zones_gym_idx on public.zones (gym_id, sort_order);
create index zones_camera_idx on public.zones (camera_id);

-- ── data_sources ────────────────────────────────────────────────────────────
create table public.data_sources (
  id            uuid primary key default gen_random_uuid(),
  gym_id        uuid not null references public.gyms (id) on delete cascade,
  type          text not null check (type in ('simulated','camera_agent','turnstile','sensor')),
  name          text not null default '',
  -- SHA-256 (hex) of the API key. The key itself is shown once and never stored.
  api_key_hash  text unique,
  api_key_prefix text,
  capabilities  jsonb not null default '{}'::jsonb,
  is_active     boolean not null default true,
  last_seen_at  timestamptz,
  created_at    timestamptz not null default now()
);
create index data_sources_gym_idx on public.data_sources (gym_id);

-- ── zone_readings (time series) ─────────────────────────────────────────────
create table public.zone_readings (
  id            bigint generated always as identity primary key,
  zone_id       uuid not null references public.zones (id) on delete cascade,
  ts            timestamptz not null,
  people_count  numeric not null check (people_count >= 0),
  occupancy_pct numeric not null check (occupancy_pct between 0 and 100),
  level         text not null check (level in ('green','yellow','red')),
  source_id     uuid references public.data_sources (id) on delete set null,
  confidence    numeric check (confidence is null or confidence between 0 and 1),
  created_at    timestamptz not null default now()
);
-- Idempotency key for ingestion (upsert on zone_id, ts) and the main read path.
create unique index zone_readings_zone_ts_idx on public.zone_readings (zone_id, ts desc);
create index zone_readings_ts_idx on public.zone_readings (ts desc);

-- ── admins ──────────────────────────────────────────────────────────────────
-- Users allowed into the internal /admin editor.
create table public.admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- ── simulator lock ──────────────────────────────────────────────────────────
-- Row-level lease so two catch-up runs never generate at the same time.
create table public.job_locks (
  name         text primary key,
  locked_until timestamptz not null
);
