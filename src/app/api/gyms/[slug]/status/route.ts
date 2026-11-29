import { NextResponse } from "next/server";
import { getGymView } from "@/lib/data/gyms";

/** Public, display-ready gym status (used by the client to refresh). */
export async function GET(_request: Request, ctx: RouteContext<"/api/gyms/[slug]/status">) {
  const { slug } = await ctx.params;
  const gym = await getGymView(slug);
  if (!gym) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json(gym, { headers: { "Cache-Control": "no-store" } });
}
