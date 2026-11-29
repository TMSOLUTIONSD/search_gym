import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { deploymentVersion, simulatorEnabled } from "@/lib/env";

export const dynamic = "force-dynamic";

const SLOT_MS = 5 * 60 * 1000;

export async function GET() {
  const startedAt = Date.now();
  const body: {
    status: "ok" | "degraded" | "error";
    version: string;
    time: string;
    database: { ok: boolean; latency_ms?: number; error?: string };
    last_reading_at: string | null;
    last_reading_age_s: number | null;
    simulator: { enabled: boolean; up_to_date: boolean | null };
  } = {
    status: "ok",
    version: deploymentVersion(),
    time: new Date().toISOString(),
    database: { ok: false },
    last_reading_at: null,
    last_reading_age_s: null,
    simulator: { enabled: simulatorEnabled(), up_to_date: null },
  };

  try {
    const supabase = createAdminClient();
    const { error: pingError } = await supabase
      .from("gyms")
      .select("id")
      .limit(1);
    if (pingError) {
      // PGRST205 / 42P01: the database answered but migrations are not applied.
      if (pingError.code === "PGRST205" || pingError.code === "42P01") {
        body.status = "degraded";
        body.database = { ok: true, latency_ms: Date.now() - startedAt, error: "schema not migrated" };
        return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
      }
      throw new Error(pingError.message);
    }
    body.database = { ok: true, latency_ms: Date.now() - startedAt };

    const { data, error } = await supabase
      .from("zone_readings")
      .select("ts")
      .order("ts", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(error.message);

    if (data?.ts) {
      const last = new Date(data.ts as string);
      body.last_reading_at = last.toISOString();
      body.last_reading_age_s = Math.round((Date.now() - last.getTime()) / 1000);
      // Up to date when the newest reading belongs to the current or the
      // previous 5-minute slot.
      const currentSlot = Math.floor(Date.now() / SLOT_MS) * SLOT_MS;
      body.simulator.up_to_date = last.getTime() >= currentSlot - SLOT_MS;
    } else {
      body.simulator.up_to_date = false;
    }
    if (body.simulator.enabled && !body.simulator.up_to_date) {
      body.status = "degraded";
    }
  } catch (err) {
    body.status = "error";
    body.database = {
      ok: false,
      error: err instanceof Error ? err.message : "unknown error",
    };
  }

  return NextResponse.json(body, {
    status: body.status === "error" ? 503 : 200,
    headers: { "Cache-Control": "no-store" },
  });
}
