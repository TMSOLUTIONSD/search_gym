/**
 * The single ingestion path for every data source. Used by POST /api/ingest
 * (external sources with an API key), /api/simulate (heartbeat), the
 * catch-up-on-read and the history seed script.
 *
 * Deliberately free of `server-only` / Next imports so local scripts can use
 * it with their own Supabase client.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  computeOccupancyPct,
  DISPLAY_WINDOW_MS,
  levelWithHysteresis,
  type Level,
} from "@/lib/levels";
import type { Reading } from "@/lib/connectors/types";

/** Readings may not be more than this far in the future (clock skew). */
export const MAX_FUTURE_SKEW_MS = 2 * 60 * 1000;

export class IngestError extends Error {
  constructor(
    readonly status: 400 | 401 | 403 | 404 | 409 | 500,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export interface IngestResult {
  received: number;
  inserted: number;
  duplicates: number;
}

interface ZoneConfig {
  id: string;
  gym_id: string;
  capacity: number;
  correction_factor: number;
  threshold_yellow: number;
  threshold_red: number;
}

interface StoredPoint {
  ts: number;
  pct: number;
  level?: Level;
}

export async function ingestReadings(
  db: SupabaseClient,
  sourceId: string,
  readings: Reading[],
  now: number = Date.now(),
): Promise<IngestResult> {
  if (readings.length === 0) return { received: 0, inserted: 0, duplicates: 0 };

  // 1. Source must exist and be active.
  const { data: source, error: sourceError } = await db
    .from("data_sources")
    .select("id, gym_id, is_active")
    .eq("id", sourceId)
    .maybeSingle();
  if (sourceError) throw new IngestError(500, "db_error", sourceError.message);
  if (!source) throw new IngestError(404, "unknown_source", "data source not found");
  if (!source.is_active) throw new IngestError(403, "source_inactive", "data source is disabled");

  // 2. Every zone must belong to the source's gym.
  const zoneIds = [...new Set(readings.map((r) => r.zone_id))];
  const { data: zones, error: zonesError } = await db
    .from("zones")
    .select("id, gym_id, capacity, correction_factor, threshold_yellow, threshold_red")
    .in("id", zoneIds);
  if (zonesError) throw new IngestError(500, "db_error", zonesError.message);
  const zoneById = new Map((zones as ZoneConfig[]).map((z) => [z.id, z]));
  const foreign = zoneIds.filter((id) => zoneById.get(id)?.gym_id !== source.gym_id);
  if (foreign.length > 0) {
    throw new IngestError(403, "zone_not_in_gym", `zones do not belong to this source's gym: ${foreign.join(", ")}`);
  }

  // 3. Timestamps must not be in the future.
  for (const r of readings) {
    if (Date.parse(r.ts) > now + MAX_FUTURE_SKEW_MS) {
      throw new IngestError(400, "future_timestamp", `reading for ${r.zone_id} is in the future: ${r.ts}`);
    }
  }

  // 4. Compute occupancy + level per zone in chronological order. History
  //    needed for the window average and hysteresis is fetched in parallel.
  const perZone = await Promise.all(
    zoneIds.map(async (zoneId) => {
      const own = readings
        .filter((r) => r.zone_id === zoneId)
        .map((r) => ({ ...r, ms: Date.parse(r.ts) }))
        .sort((a, b) => a.ms - b.ms);
      const minMs = own[0].ms;
      const maxMs = own[own.length - 1].ms;
      const [previous, existing] = await Promise.all([
        latestLevelBefore(db, zoneId, minMs),
        storedPoints(db, zoneId, minMs - DISPLAY_WINDOW_MS, maxMs),
      ]);
      return { zoneId, own, previous, existing };
    }),
  );

  const rows: Record<string, unknown>[] = [];
  let duplicates = 0;
  for (const { zoneId, own, previous, existing } of perZone) {
    const zone = zoneById.get(zoneId)!;
    const existingByTs = new Map(existing.map((p) => [p.ts, p]));
    const points = [...existing];
    let prevLevel: Level | null = previous;
    const thresholds = { yellow: zone.threshold_yellow, red: zone.threshold_red };

    for (const r of own) {
      const stored = existingByTs.get(r.ms);
      if (stored) {
        // Idempotent: (zone_id, ts) already stored — first write wins.
        duplicates++;
        prevLevel = stored.level ?? prevLevel;
        continue;
      }
      const pct = computeOccupancyPct(r.people_count, Number(zone.correction_factor), zone.capacity);
      points.push({ ts: r.ms, pct });
      const window = points.filter((p) => p.ts > r.ms - DISPLAY_WINDOW_MS && p.ts <= r.ms);
      const displayed = window.reduce((s, p) => s + p.pct, 0) / window.length;
      const level = levelWithHysteresis(displayed, prevLevel, thresholds);
      prevLevel = level;
      rows.push({
        zone_id: zoneId,
        ts: new Date(r.ms).toISOString(),
        people_count: r.people_count,
        occupancy_pct: pct,
        level,
        source_id: sourceId,
        confidence: r.confidence ?? null,
      });
    }
  }

  // 5. Upsert (ignore duplicates: concurrent heartbeat + catch-up are safe).
  let inserted = 0;
  for (let i = 0; i < rows.length; i += 1000) {
    const chunk = rows.slice(i, i + 1000);
    const { data, error } = await db
      .from("zone_readings")
      .upsert(chunk, { onConflict: "zone_id,ts", ignoreDuplicates: true })
      .select("id");
    if (error) throw new IngestError(500, "db_error", error.message);
    inserted += data?.length ?? 0;
  }
  duplicates += rows.length - inserted;

  await db.from("data_sources").update({ last_seen_at: new Date(now).toISOString() }).eq("id", sourceId);

  return { received: readings.length, inserted, duplicates };
}

async function latestLevelBefore(db: SupabaseClient, zoneId: string, beforeMs: number): Promise<Level | null> {
  const { data, error } = await db
    .from("zone_readings")
    .select("level")
    .eq("zone_id", zoneId)
    .lt("ts", new Date(beforeMs).toISOString())
    .order("ts", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new IngestError(500, "db_error", error.message);
  return (data?.level as Level | undefined) ?? null;
}

async function storedPoints(db: SupabaseClient, zoneId: string, fromExclusiveMs: number, toMs: number) {
  const out: StoredPoint[] = [];
  const PAGE = 1000;
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await db
      .from("zone_readings")
      .select("ts, occupancy_pct, level")
      .eq("zone_id", zoneId)
      .gt("ts", new Date(fromExclusiveMs).toISOString())
      .lte("ts", new Date(toMs).toISOString())
      .order("ts", { ascending: true })
      .range(offset, offset + PAGE - 1);
    if (error) throw new IngestError(500, "db_error", error.message);
    for (const row of data ?? []) out.push({ ts: Date.parse(row.ts as string), pct: Number(row.occupancy_pct), level: row.level as Level });
    if (!data || data.length < PAGE) break;
  }
  return out;
}
