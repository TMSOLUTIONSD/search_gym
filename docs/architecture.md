# Architecture

## Data model (`supabase/migrations`)

| Table | Purpose | Public (anon) access |
|---|---|---|
| `gyms` | Gym, location (`geography(Point)`), timezone, opening hours | active gyms, all columns |
| `cameras` | Camera + reference image path (private Storage) | none |
| `zones` | Training zone, **one camera per zone**, polygon (0–1), capacity, correction factor, thresholds | `id, gym_id, name, kind, sort_order, threshold_*` only |
| `data_sources` | Source of readings (`simulated`, `camera_agent`, …) with hashed API key | none |
| `zone_readings` | Time series, unique `(zone_id, ts)` | `ts, occupancy_pct, level, confidence` (no raw `people_count`) |
| `admins` | Users allowed in `/admin` | own row |
| `job_locks` | Lease to avoid concurrent simulator runs | none |

Read models (service role only, they expose capacity):

- `zone_status`: latest reading per zone, displayed value = mean of the last 5-minute window, `is_stale` (> 15 min).
- `gym_status`: capacity-weighted mean of non-stale zones and its level (mirrors `computeGymStatus`).
- `search_gyms(q, lat, lng, radius_m)`: text + `ST_DWithin` search over active gyms that have data.

## Level logic (`src/lib/levels.ts`)

Pure functions with unit tests:

- `occupancy_pct = min(100, people_count × correction_factor / capacity × 100)`
- Levels: green < 31 ≤ yellow < 70 ≤ red (per-zone configurable).
- Hysteresis of 3 points: going up only needs the threshold; going down needs `threshold − 3`.
- Gym level: capacity-weighted mean of fresh zones, same thresholds. No people totals are ever shown.
- Stale: last reading older than 15 minutes ⇒ grey, “No recent data”.

The server computes `occupancy_pct` and `level` at ingestion. Sources never send colours.
