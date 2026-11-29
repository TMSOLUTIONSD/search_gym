/**
 * Runs the SimulatedConnector for every gym that has an active "simulated"
 * data source, generating the 5-minute slots that are due and missing (at
 * most the last 60 minutes) and delivering them through `ingestReadings`.
 *
 * Used by the heartbeat (/api/simulate, called by pg_cron) and by the
 * catch-up-on-read. Both are idempotent: the simulator is deterministic and
 * ingestion ignores duplicate (zone_id, ts), and a DB lease prevents two
 * generations from running at the same time.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { SimulatedConnector, type SimulatedZone } from "@/lib/connectors/simulated";
import { ingestReadings } from "@/lib/ingest/core";
import type { OpeningHours, ZoneKind } from "@/lib/simulator/simulate";
import { SLOT_MS, slotFloor, slotsBetween } from "@/lib/time";

export const MAX_CATCH_UP_MS = 60 * 60 * 1000;
const LOCK_NAME = "simulator";
const LOCK_TTL_S = 30;

export interface RunOptions {
  seed: string;
  now?: number;
  /** Restrict to these gyms (catch-up on read). Default: all gyms. */
  gymIds?: string[];
  maxCatchUpMs?: number;
}

export type RunResult =
  | { status: "up_to_date"; checkedZones: number }
  | { status: "locked" }
  | { status: "generated"; slots: number; inserted: number; duplicates: number };

interface SourceRow {
  id: string;
  gym_id: string;
  gyms: { timezone: string; opening_hours: OpeningHours; is_active: boolean } | null;
}

interface ZoneRow {
  id: string;
  gym_id: string;
  kind: ZoneKind;
  capacity: number;
  correction_factor: number;
}

export async function runSimulator(db: SupabaseClient, opts: RunOptions): Promise<RunResult> {
  const now = opts.now ?? Date.now();
  const currentSlot = slotFloor(now);
  const maxCatchUp = opts.maxCatchUpMs ?? MAX_CATCH_UP_MS;

  // Gyms fed by the simulator.
  let sourceQuery = db
    .from("data_sources")
    .select("id, gym_id, gyms!inner(timezone, opening_hours, is_active)")
    .eq("type", "simulated")
    .eq("is_active", true);
  if (opts.gymIds) sourceQuery = sourceQuery.in("gym_id", opts.gymIds);
  const { data: sourceData, error: sourceError } = await sourceQuery;
  if (sourceError) throw new Error(sourceError.message);
  const sources = (sourceData as unknown as SourceRow[]).filter((s) => s.gyms?.is_active);
  if (sources.length === 0) return { status: "up_to_date", checkedZones: 0 };
  const gymIds = sources.map((s) => s.gym_id);

  // Cheap freshness check before taking the lock.
  const lastByZone = await latestTsByZone(db, gymIds);
  const due = [...lastByZone.values()].some((last) => last === null || last < currentSlot);
  if (!due) return { status: "up_to_date", checkedZones: lastByZone.size };

  const { data: locked, error: lockError } = await db.rpc("try_acquire_lock", {
    lock_name: LOCK_NAME,
    ttl_seconds: LOCK_TTL_S,
  });
  if (lockError) throw new Error(lockError.message);
  if (!locked) return { status: "locked" };

  try {
    const { data: zoneData, error: zoneError } = await db
      .from("zones")
      .select("id, gym_id, kind, capacity, correction_factor")
      .in("gym_id", gymIds);
    if (zoneError) throw new Error(zoneError.message);
    const zones = zoneData as ZoneRow[];

    const perGym = await Promise.all(
      sources.map(async (source) => {
        const readings = [];
        let slots = 0;
        for (const zone of zones.filter((z) => z.gym_id === source.gym_id)) {
          const last = lastByZone.get(zone.id) ?? null;
          const from = Math.max(last ?? -Infinity, currentSlot - maxCatchUp);
          const due = slotsBetween(from, currentSlot);
          if (due.length === 0) continue;
          const simZone: SimulatedZone = {
            id: zone.id,
            kind: zone.kind,
            capacity: zone.capacity,
            correctionFactor: Number(zone.correction_factor),
            timezone: source.gyms!.timezone,
            openingHours: source.gyms!.opening_hours,
          };
          readings.push(...(await new SimulatedConnector(source.id, [simZone], due, opts.seed).collect()));
          slots += due.length;
        }
        if (readings.length === 0) return { slots, inserted: 0, duplicates: 0 };
        const result = await ingestReadings(db, source.id, readings, now);
        return { slots, inserted: result.inserted, duplicates: result.duplicates };
      }),
    );
    const slots = perGym.reduce((s, g) => s + g.slots, 0);
    const inserted = perGym.reduce((s, g) => s + g.inserted, 0);
    const duplicates = perGym.reduce((s, g) => s + g.duplicates, 0);
    return { status: "generated", slots, inserted, duplicates };
  } finally {
    await db.rpc("release_lock", { lock_name: LOCK_NAME });
  }
}

async function latestTsByZone(db: SupabaseClient, gymIds: string[]) {
  const { data, error } = await db
    .from("zone_status")
    .select("zone_id, last_ts")
    .in("gym_id", gymIds);
  if (error) throw new Error(error.message);
  const map = new Map<string, number | null>();
  for (const row of data ?? []) {
    map.set(row.zone_id as string, row.last_ts ? Date.parse(row.last_ts as string) : null);
  }
  return map;
}

/** Milliseconds until the next 5-minute reading is due. */
export function msUntilNextSlot(now: number = Date.now()): number {
  return slotFloor(now) + SLOT_MS - now;
}
