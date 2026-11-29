import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { simulatorEnabled, simulatorSeed } from "@/lib/env";
import { runSimulator } from "@/lib/simulator/run";

/**
 * Catch-up on read (safety net for the pg_cron heartbeat): before serving a
 * gym's data, generate any due-but-missing 5-minute slots (≤ 60 min) through
 * the normal ingestion path. Never fails the read.
 */
export async function catchUpOnRead(db: SupabaseClient, gymIds?: string[]): Promise<void> {
  if (!simulatorEnabled()) return;
  try {
    await runSimulator(db, { seed: simulatorSeed(), gymIds });
  } catch (err) {
    console.error("catch-up failed", err);
  }
}
