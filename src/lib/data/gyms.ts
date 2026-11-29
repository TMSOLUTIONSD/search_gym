import "server-only";
import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  computeGymStatus,
  DEFAULT_THRESHOLDS,
  levelWithHysteresis,
  zoneDisplayLevel,
  type DisplayLevel,
  type Level,
} from "@/lib/levels";
import { SLOT_MS } from "@/lib/time";
import { catchUpOnRead } from "./catch-up";

/** Public, display-ready status of a zone. No capacity, no people count. */
export interface ZoneView {
  id: string;
  name: string;
  kind: string;
  sortOrder: number;
  pct: number | null;
  level: DisplayLevel;
  lastTs: string | null;
  thresholds: { yellow: number; red: number };
}

export interface GymSummary {
  id: string;
  slug: string;
  name: string;
  address: string;
  city: string;
  district: string;
  lat: number;
  lng: number;
}

export interface GymView extends GymSummary {
  pct: number | null;
  level: DisplayLevel;
  lastTs: string | null;
  /** When the next 5-minute reading is expected (from the last reading ts). */
  nextUpdateAt: string | null;
  zones: ZoneView[];
}

interface ZoneStatusRow {
  zone_id: string;
  gym_id: string;
  name: string;
  kind: string;
  sort_order: number;
  capacity: number;
  threshold_yellow: number;
  threshold_red: number;
  last_ts: string | null;
  level: Level | null;
  display_pct: number | null;
}

export function buildGymView(gym: GymSummary, rows: ZoneStatusRow[], now = Date.now()): GymView {
  const zones: ZoneView[] = rows
    .filter((r) => r.gym_id === gym.id)
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((r) => {
      const thresholds = { yellow: r.threshold_yellow, red: r.threshold_red };
      // Level of the displayed (window-averaged) value, using the stored level
      // as the hysteresis state. Equal to the stored level unless an older
      // reading was back-filled into the window after it was computed.
      const current =
        r.level && r.display_pct !== null
          ? levelWithHysteresis(Number(r.display_pct), r.level, thresholds)
          : r.level;
      const level = zoneDisplayLevel(current, r.last_ts, now);
      return {
        id: r.zone_id,
        name: r.name,
        kind: r.kind,
        sortOrder: r.sort_order,
        pct: level === "stale" || r.display_pct === null ? null : Number(r.display_pct),
        level,
        lastTs: r.last_ts,
        thresholds,
      };
    });
  const status = computeGymStatus(
    rows
      .filter((r) => r.gym_id === gym.id)
      .map((r) => ({
        capacity: r.capacity,
        pct: r.display_pct === null ? null : Number(r.display_pct),
        lastTs: r.last_ts,
      })),
    now,
    DEFAULT_THRESHOLDS,
  );
  const lastMs = Math.max(0, ...zones.map((z) => (z.lastTs ? Date.parse(z.lastTs) : 0)));
  return {
    ...gym,
    pct: status.pct,
    level: status.level,
    lastTs: lastMs ? new Date(lastMs).toISOString() : null,
    nextUpdateAt: lastMs ? new Date(lastMs + SLOT_MS).toISOString() : null,
    zones,
  };
}

const GYM_COLUMNS = "id, slug, name, address, city, district, lat, lng";

function toSummary(row: Record<string, unknown>): GymSummary {
  return {
    id: row.id as string,
    slug: row.slug as string,
    name: row.name as string,
    address: row.address as string,
    city: row.city as string,
    district: row.district as string,
    lat: Number(row.lat),
    lng: Number(row.lng),
  };
}

async function zoneStatusFor(gymIds: string[]): Promise<ZoneStatusRow[]> {
  const { data, error } = await createAdminClient()
    .from("zone_status")
    .select("zone_id, gym_id, name, kind, sort_order, capacity, threshold_yellow, threshold_red, last_ts, level, display_pct")
    .in("gym_id", gymIds);
  if (error) throw new Error(error.message);
  return data as ZoneStatusRow[];
}

/** Gym + zones for the detail page. Runs the catch-up first. */
export const getGymView = cache(async (slug: string): Promise<GymView | null> => {
  const db = createAdminClient();
  const { data, error } = await db
    .from("gyms")
    .select(GYM_COLUMNS)
    .eq("slug", slug)
    .eq("is_active", true)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const gym = toSummary(data);
  await catchUpOnRead(db, [gym.id]);
  return buildGymView(gym, await zoneStatusFor([gym.id]));
});

/** Light gym entry for lists, selectors and the map. */
export interface GymListItem extends GymSummary {
  distanceM: number | null;
  pct: number | null;
  level: GymView["level"];
}

export interface ListGymsParams {
  q?: string;
  lat?: number;
  lng?: number;
  radiusM?: number;
}

/** Active gyms that have data, with their overall level. Runs the catch-up first. */
export const listGyms = cache(async (params: ListGymsParams = {}): Promise<GymListItem[]> => {
  const db = createAdminClient();
  await catchUpOnRead(db);
  const { data, error } = await db.rpc("search_gyms", {
    q: params.q ?? null,
    lat: params.lat ?? null,
    lng: params.lng ?? null,
    radius_m: params.radiusM ?? null,
  });
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as (Record<string, unknown> & { distance_m: number | null })[];
  if (rows.length === 0) return [];
  const statuses = await zoneStatusFor(rows.map((r) => r.id as string));
  const now = Date.now();
  return rows.map((r) => {
    const view = buildGymView(toSummary(r), statuses, now);
    return {
      id: view.id, slug: view.slug, name: view.name, address: view.address,
      city: view.city, district: view.district, lat: view.lat, lng: view.lng,
      distanceM: r.distance_m === null ? null : Number(r.distance_m),
      pct: view.pct,
      level: view.level,
    };
  });
});
