import "server-only";
import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildSeries, openRanges, type PeakHoursData, type PeakZone, type ZoneDayRow } from "@/lib/peak-hours";
import type { OpeningHours } from "@/lib/simulator/simulate";

async function load(gymId: string): Promise<PeakHoursData | null> {
  const db = createAdminClient();
  const [gymRes, zonesRes, rowsRes] = await Promise.all([
    db.from("gyms").select("timezone, opening_hours").eq("id", gymId).maybeSingle(),
    db.from("zones").select("id, kind, capacity, sort_order, threshold_yellow, threshold_red").eq("gym_id", gymId),
    db.rpc("peak_hours", { p_gym_id: gymId, p_weeks: 4 }),
  ]);
  for (const r of [gymRes, zonesRes, rowsRes]) if (r.error) throw new Error(r.error.message);
  if (!gymRes.data) return null;
  return {
    timezone: gymRes.data.timezone as string,
    open: openRanges(gymRes.data.opening_hours as OpeningHours),
    // Capacities are only used here to weight the gym series; they are not returned.
    series: buildSeries(rowsRes.data as ZoneDayRow[], zonesRes.data as PeakZone[]),
  };
}

/** 4-week hourly averages. Changes slowly, so it is cached for an hour. */
export const getPeakHours = (gymId: string) =>
  unstable_cache(() => load(gymId), ["peak-hours-v2", gymId], { revalidate: 3600, tags: [`peak-hours:${gymId}`] })();
