import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { matchesCronSecret } from "@/lib/secrets";
import { bearerToken } from "@/lib/ingest/api-key";

/**
 * GET /api/keepalive — daily light query so the free Supabase project is not
 * paused for inactivity. Called by Vercel Cron (Authorization: Bearer
 * CRON_SECRET) and by a GitHub Actions workflow as a backup.
 */
export async function GET(request: NextRequest) {
  if (!matchesCronSecret(bearerToken(request.headers.get("authorization")))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { count, error } = await createAdminClient()
    .from("gyms")
    .select("id", { count: "exact", head: true });
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 503 });
  return NextResponse.json({ ok: true, gyms: count, time: new Date().toISOString() });
}
