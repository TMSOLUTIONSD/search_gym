import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ingestBodySchema } from "@/lib/ingest/schema";
import { IngestError, ingestReadings } from "@/lib/ingest/core";
import { bearerToken, hashApiKey } from "@/lib/ingest/api-key";

/**
 * POST /api/ingest — the single contract for every data source.
 * See docs/ingest.md.
 */
export async function POST(request: NextRequest) {
  const token = bearerToken(request.headers.get("authorization"));
  if (!token) return error(401, "missing_api_key", "Authorization: Bearer <api key> required");

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return error(400, "invalid_json", "body must be JSON");
  }
  const parsed = ingestBodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_body", issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })) },
      { status: 400 },
    );
  }

  const db = createAdminClient();
  const { data: source, error: dbError } = await db
    .from("data_sources")
    .select("id")
    .eq("api_key_hash", hashApiKey(token))
    .maybeSingle();
  if (dbError) return error(500, "db_error", dbError.message);
  if (!source) return error(401, "invalid_api_key", "unknown API key");
  if (source.id !== parsed.data.source_id) {
    return error(403, "source_mismatch", "API key does not belong to source_id");
  }

  try {
    const result = await ingestReadings(db, source.id, parsed.data.readings);
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    if (err instanceof IngestError) return error(err.status, err.code, err.message);
    throw err;
  }
}

function error(status: number, code: string, message: string) {
  return NextResponse.json({ error: code, message }, { status });
}
