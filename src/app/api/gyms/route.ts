import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { listGyms } from "@/lib/data/gyms";

const querySchema = z
  .object({
    q: z.string().trim().max(80).optional(),
    lat: z.coerce.number().min(-90).max(90).optional(),
    lng: z.coerce.number().min(-180).max(180).optional(),
    radius_m: z.coerce.number().min(100).max(100_000).optional(),
  })
  .refine((v) => (v.lat === undefined) === (v.lng === undefined), { message: "lat and lng go together" });

/** GET /api/gyms?q=&lat=&lng=&radius_m= — text + PostGIS radius search. */
export async function GET(request: NextRequest) {
  const parsed = querySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_query", issues: parsed.error.issues }, { status: 400 });
  }
  const { q, lat, lng, radius_m } = parsed.data;
  const gyms = await listGyms({ q: q || undefined, lat, lng, radiusM: radius_m });
  return NextResponse.json(gyms, { headers: { "Cache-Control": "no-store" } });
}
