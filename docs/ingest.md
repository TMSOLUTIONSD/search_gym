# Ingestion contract — `POST /api/ingest`

Every data source (the simulator today, the on-site camera agent, turnstiles
or sensors tomorrow) sends **raw people counts per zone** to this endpoint.
The server validates them and computes `occupancy_pct` and `level`.
**Sources never send colours or percentages.**

## Authentication

```
Authorization: Bearer <api key>
```

Each data source has its own API key (created in `/admin`, or with
`pnpm create-source <gym-slug>`). The key is shown **once**; only its SHA-256
hash is stored. The key must belong to the `source_id` in the body.

## Request

```json
{
  "source_id": "uuid",
  "readings": [
    { "zone_id": "uuid", "ts": "2026-11-29T18:05:00Z", "people_count": 12, "confidence": 0.9 }
  ]
}
```

| Field | Rules |
|---|---|
| `source_id` | UUID of the data source that owns the API key |
| `readings` | 1–1000 items; no duplicate `(zone_id, ts)` within a request |
| `zone_id` | Zone of **the same gym** as the source |
| `ts` | ISO-8601 with offset. Use the start of the 5-minute block. Max 2 min in the future |
| `people_count` | Number ≥ 0: people inside the zone polygon as seen by the camera |
| `confidence` | Optional, 0–1 |

## Server-side processing

1. `occupancy_pct = min(100, people_count × correction_factor / capacity × 100)`
   (`correction_factor` compensates the part of the zone the camera cannot see).
2. Displayed value = mean of the zone's readings in the 5 minutes ending at `ts`.
3. `level` = green / yellow / red with the zone thresholds (default 31 / 70)
   and a 3-point hysteresis when going down.
4. Idempotent on `(zone_id, ts)`: re-sending a reading is a no-op
   (first write wins), so retries are safe.

## Responses

| Status | Body | When |
|---|---|---|
| 200 | `{ "received": 3, "inserted": 3, "duplicates": 0 }` | OK |
| 400 | `{ "error": "invalid_body", "issues": [...] }` | Schema error, future `ts`, bad JSON |
| 401 | `{ "error": "missing_api_key" \| "invalid_api_key" }` | No / unknown key |
| 403 | `{ "error": "source_mismatch" }` | Key belongs to another source |
| 403 | `{ "error": "zone_not_in_gym" }` | A zone belongs to another gym |
| 403 | `{ "error": "source_inactive" }` | Source disabled |

## Example

```bash
curl -X POST https://<your-app>.vercel.app/api/ingest \
  -H "Authorization: Bearer sgk_xxx" \
  -H "Content-Type: application/json" \
  -d '{"source_id":"<uuid>","readings":[{"zone_id":"<uuid>","ts":"2026-11-29T18:05:00Z","people_count":12,"confidence":0.9}]}'
```

## Camera agent notes (future)

- Draw one polygon (ROI) per zone in `/admin`; points are normalised 0–1.
- Each zone is assigned to **one** camera only (best angle) to avoid double counting.
- Count people whose feet point falls inside the polygon; send one reading per
  zone every 5 minutes (or more often — the server averages the 5-minute window).

## Adding a connector

Implement `Connector` (`src/lib/connectors/types.ts`): `id`, `type`,
`capabilities`, `collect(): Promise<Reading[]>`, and deliver its readings with
`ingestReadings()` (in-process) or this endpoint (remote). The frontend and the
data model do not change.
