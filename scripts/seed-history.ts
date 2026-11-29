/**
 * Fills the last N weeks (default 4) of readings for every gym with an
 * active simulated source, so the peak-hours chart has data from day one.
 * Runs locally (`pnpm seed:history`), never on Vercel. Goes through the same
 * ingestion path as everything else; re-running it is a no-op.
 *
 *   pnpm seed:history            # 4 weeks
 *   pnpm seed:history --weeks 1
 */
import { SimulatedConnector } from "@/lib/connectors/simulated";
import { ingestReadings } from "@/lib/ingest/core";
import type { OpeningHours, ZoneKind } from "@/lib/simulator/simulate";
import { SLOT_MS, slotFloor, slotsBetween } from "@/lib/time";
import { scriptClient } from "./_db";

const weeksArg = process.argv.indexOf("--weeks");
const weeks = weeksArg > -1 ? Number(process.argv[weeksArg + 1]) : 4;
const seed = process.env.SIMULATOR_SEED || "search-gym";
const CHUNK_SLOTS = 7 * 24 * 12; // one week per request

async function main() {
  const db = scriptClient();
  const now = Date.now();
  const end = slotFloor(now);
  const start = end - weeks * 7 * 24 * 60 * 60 * 1000;

  const { data: sources, error } = await db
    .from("data_sources")
    .select("id, gym_id, gyms!inner(name, timezone, opening_hours, is_active)")
    .eq("type", "simulated")
    .eq("is_active", true);
  if (error) throw error;

  console.log(`Seeding ${weeks} week(s) of history (seed "${seed}") for ${sources.length} gym(s)…`);
  let total = 0;
  for (const source of sources as unknown as {
    id: string; gym_id: string;
    gyms: { name: string; timezone: string; opening_hours: OpeningHours };
  }[]) {
    const { data: zones, error: zErr } = await db
      .from("zones")
      .select("id, kind, capacity, correction_factor")
      .eq("gym_id", source.gym_id);
    if (zErr) throw zErr;

    await Promise.all(
      zones.map(async (z) => {
        const slots = slotsBetween(start - SLOT_MS, end);
        for (let i = 0; i < slots.length; i += CHUNK_SLOTS) {
          const chunk = slots.slice(i, i + CHUNK_SLOTS);
          const readings = await new SimulatedConnector(
            source.id,
            [{
              id: z.id as string,
              kind: z.kind as ZoneKind,
              capacity: z.capacity as number,
              correctionFactor: Number(z.correction_factor),
              timezone: source.gyms.timezone,
              openingHours: source.gyms.opening_hours,
            }],
            chunk,
            seed,
          ).collect();
          const r = await ingestReadings(db, source.id, readings, now);
          total += r.inserted;
        }
      }),
    );
    console.log(`  ✓ ${source.gyms.name}: ${zones.length} zones`);
  }
  console.log(`Done. ${total} new readings in ${((Date.now() - now) / 1000).toFixed(1)} s.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
