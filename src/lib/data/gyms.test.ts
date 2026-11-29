import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));
vi.mock("./catch-up", () => ({ catchUpOnRead: async () => {} }));

const { buildGymView } = await import("./gyms");

const NOW = Date.parse("2026-11-29T18:02:00Z");
const gym = { id: "g", slug: "g", name: "G", address: "", city: "", district: "", lat: 0, lng: 0 };
const row = (over: Partial<Parameters<typeof buildGymView>[1][number]>) => ({
  zone_id: "z", gym_id: "g", name: "Z", kind: "legs", sort_order: 1, capacity: 20,
  threshold_yellow: 31, threshold_red: 70, last_ts: "2026-11-29T18:00:00Z", level: "green" as const,
  display_pct: 20, ...over,
});

describe("buildGymView", () => {
  it("derives countdown from the last reading", () => {
    const v = buildGymView(gym, [row({})], NOW);
    expect(v.nextUpdateAt).toBe("2026-11-29T18:05:00.000Z");
  });
  it("re-evaluates the level of the displayed value with hysteresis", () => {
    expect(buildGymView(gym, [row({ display_pct: 54, level: "green" })], NOW).zones[0].level).toBe("yellow");
    expect(buildGymView(gym, [row({ display_pct: 68, level: "red" })], NOW).zones[0].level).toBe("red");
  });
  it("greys out stale zones and hides their value", () => {
    const v = buildGymView(gym, [row({ last_ts: "2026-11-29T17:40:00Z", level: "red", display_pct: 90 })], NOW);
    expect(v.zones[0]).toMatchObject({ level: "stale", pct: null });
    expect(v.level).toBe("stale");
  });
  it("never exposes capacity or counts", () => {
    const v = buildGymView(gym, [row({})], NOW);
    expect(JSON.stringify(v)).not.toMatch(/capacity|people/);
  });
});
