import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { simulatorEnabled, simulatorSeed } from "@/lib/env";
import { matchesCronSecret } from "@/lib/secrets";
import { runSimulator } from "@/lib/simulator/run";

/**
 * POST /api/simulate — 5-minute heartbeat, called by Supabase pg_cron + pg_net
 * with the `x-cron-secret` header. Runs the SimulatedConnector through the
 * same ingestion path as /api/ingest.
 */
export async function POST(request: NextRequest) {
  if (!matchesCronSecret(request.headers.get("x-cron-secret"))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!simulatorEnabled()) {
    return NextResponse.json({ status: "disabled" });
  }
  const started = Date.now();
  const result = await runSimulator(createAdminClient(), { seed: simulatorSeed() });
  return NextResponse.json({ ...result, duration_ms: Date.now() - started });
}
