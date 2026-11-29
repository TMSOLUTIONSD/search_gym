import { describe, expect, it } from "vitest";
import { computeOccupancyPct } from "@/lib/levels";
import { SLOT_MS, slotFloor, slotsBetween } from "@/lib/time";
import { localTime, simulate, type SimulationContext } from "./simulate";

const ctx: SimulationContext = {
  kind: "free_weights",
  capacity: 30,
  correctionFactor: 1.1,
  timezone: "Europe/Madrid",
  openingHours: {
    "1": ["06:00", "23:00"], "2": ["06:00", "23:00"], "3": ["06:00", "23:00"],
    "4": ["06:00", "23:00"], "5": ["06:00", "22:30"], "6": ["09:00", "21:00"], "7": null,
  },
};
// Monday 2026-11-23 in Madrid (UTC+1 in winter).
const madrid = (day: number, hh: number, mm = 0) =>
  Date.UTC(2026, 10, 23 + day, hh - 1, mm);
const pct = (ts: number, zone = "zone-a", c = ctx) => {
  const v = simulate(zone, ts, "seed", c);
  return computeOccupancyPct(v.peopleCount, c.correctionFactor, c.capacity);
};
const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

describe("time slots", () => {
  it("floors to 5-minute blocks", () => {
    expect(slotFloor(Date.UTC(2026, 0, 1, 10, 7, 30))).toBe(Date.UTC(2026, 0, 1, 10, 5));
  });
  it("lists the slots in a range", () => {
    const a = Date.UTC(2026, 0, 1, 10, 0);
    expect(slotsBetween(a, a + 3 * SLOT_MS)).toEqual([a + SLOT_MS, a + 2 * SLOT_MS, a + 3 * SLOT_MS]);
  });
});

describe("simulate", () => {
  it("is deterministic for the same zone, slot and seed", () => {
    const ts = madrid(0, 19, 30);
    expect(simulate("z", ts, "s", ctx)).toEqual(simulate("z", ts, "s", ctx));
  });
  it("changes with the seed and the zone", () => {
    const series = (zone: string, seed: string) =>
      Array.from({ length: 24 }, (_, i) => simulate(zone, madrid(0, 17) + i * SLOT_MS, seed, ctx).peopleCount);
    expect(series("a", "s1")).not.toEqual(series("a", "s2"));
    expect(series("a", "s1")).not.toEqual(series("b", "s1"));
  });
  it("is empty while the gym is closed", () => {
    expect(simulate("z", madrid(0, 3), "s", ctx).peopleCount).toBe(0);
    expect(simulate("z", madrid(0, 23, 30), "s", ctx).peopleCount).toBe(0);
    expect(simulate("z", madrid(6, 12), "s", ctx).peopleCount).toBe(0); // closed on Sunday
  });
  it("has morning and evening peaks above the midday valley", () => {
    const hourAvg = (h: number) =>
      avg(Array.from({ length: 12 }, (_, i) => pct(madrid(1, h) + i * SLOT_MS)));
    const morning = hourAvg(8);
    const midday = hourAvg(15);
    const evening = hourAvg(19);
    expect(evening).toBeGreaterThan(midday + 15);
    expect(morning).toBeGreaterThan(midday);
    expect(hourAvg(22)).toBeLessThan(evening);
  });
  it("uses different profiles per zone type", () => {
    const cardio = { ...ctx, kind: "cardio" as const };
    const morningCardio = avg(Array.from({ length: 12 }, (_, i) => pct(madrid(1, 8) + i * SLOT_MS, "z", cardio)));
    const morningWeights = avg(Array.from({ length: 12 }, (_, i) => pct(madrid(1, 8) + i * SLOT_MS, "z", ctx)));
    expect(morningCardio).toBeGreaterThan(morningWeights);
  });
  it("drifts smoothly between consecutive readings", () => {
    const values = Array.from({ length: 36 }, (_, i) => pct(madrid(2, 10) + i * SLOT_MS));
    const jumps = values.slice(1).map((v, i) => Math.abs(v - values[i]));
    expect(Math.max(...jumps)).toBeLessThan(20);
  });
  it("stays within valid ranges", () => {
    for (let i = 0; i < 2016; i++) {
      const v = simulate("z", madrid(0, 0) + i * SLOT_MS, "s", ctx);
      expect(v.peopleCount).toBeGreaterThanOrEqual(0);
      expect(Number.isInteger(v.peopleCount)).toBe(true);
      expect(v.confidence).toBeGreaterThanOrEqual(0.86);
      expect(v.confidence).toBeLessThanOrEqual(0.98);
    }
  });
  it("reads local time in the gym timezone (DST aware)", () => {
    expect(localTime(Date.UTC(2026, 6, 1, 6, 0), "Europe/Madrid")).toEqual({ isoDay: 3, minutes: 8 * 60 });
    expect(localTime(Date.UTC(2026, 0, 7, 6, 0), "Europe/Madrid")).toEqual({ isoDay: 3, minutes: 7 * 60 });
  });
});
