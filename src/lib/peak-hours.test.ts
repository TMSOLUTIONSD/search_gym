import { describe, expect, it } from "vitest";
import { buildSeries, openHourRange, quietestWindow, weightedHourly, type Hourly } from "./peak-hours";

const hours = (vals: Record<number, number | null>): Hourly =>
  Array.from({ length: 24 }, (_, h) => (h in vals ? vals[h] : null));

describe("openHourRange", () => {
  it("covers every hour that overlaps the opening window", () => {
    expect(openHourRange(["06:00", "23:00"])).toEqual([6, 23]);
    expect(openHourRange(["06:30", "22:30"])).toEqual([6, 23]);
    expect(openHourRange(["09:00", "15:00"])).toEqual([9, 15]);
  });
  it("is null when closed", () => {
    expect(openHourRange(null)).toBeNull();
    expect(openHourRange(undefined)).toBeNull();
  });
});

describe("weightedHourly", () => {
  it("weights by capacity and skips zones without data", () => {
    const out = weightedHourly([
      { capacity: 10, hourly: hours({ 8: 90, 9: 50 }) },
      { capacity: 30, hourly: hours({ 8: 10, 9: null }) },
    ]);
    expect(out[8]).toBe(30);
    expect(out[9]).toBe(50);
    expect(out[10]).toBeNull();
  });
});

describe("quietestWindow", () => {
  const v = hours({ 6: 20, 7: 60, 8: 70, 9: 30, 10: 10, 11: 12, 12: 25, 13: 40 });
  it("finds the lowest 2-hour window inside opening hours", () => {
    expect(quietestWindow(v, [6, 14])).toEqual({ from: 10, to: 12 });
  });
  it("ignores hours outside the opening window", () => {
    expect(quietestWindow(v, [6, 10])).toEqual({ from: 6, to: 8 });
  });
  it("skips windows with gaps and survives sparse data", () => {
    const sparse = hours({ 6: 5, 8: 40, 9: 45 });
    expect(quietestWindow(sparse, [6, 10])).toEqual({ from: 8, to: 10 });
    expect(quietestWindow(hours({}), [6, 10])).toBeNull();
  });
  it("is null when the gym is closed", () => {
    expect(quietestWindow(v, null)).toBeNull();
  });
});

describe("buildSeries", () => {
  it("gives each zone its own thresholds and the gym series the defaults", () => {
    const series = buildSeries(
      [],
      [
        { id: "a", kind: "legs", capacity: 10, sort_order: 1, threshold_yellow: 40, threshold_red: 85 },
        { id: "b", kind: "arms", capacity: 10, sort_order: 2 },
      ],
    );
    expect(series.find((x) => x.id === "gym")?.thresholds).toEqual({ yellow: 31, red: 70 });
    expect(series.find((x) => x.id === "a")?.thresholds).toEqual({ yellow: 40, red: 85 });
    expect(series.find((x) => x.id === "b")?.thresholds).toEqual({ yellow: 31, red: 70 });
  });

  it("returns the gym series first and zones by sort order, with empty days filled", () => {
    const series = buildSeries(
      [
        { zone_id: "b", isodow: 1, hourly: hours({ 8: 40 }).map((x) => (x === null ? null : String(x))) },
        { zone_id: "a", isodow: 1, hourly: hours({ 8: 80 }) },
      ],
      [
        { id: "a", kind: "legs", capacity: 10, sort_order: 2 },
        { id: "b", kind: "arms", capacity: 30, sort_order: 1 },
      ],
    );
    expect(series.map((s) => s.id)).toEqual(["gym", "b", "a"]);
    expect(series[0].days[1][8]).toBe(50);
    expect(series[1].days[1][8]).toBe(40);
    expect(series[2].days[3].every((v) => v === null)).toBe(true);
  });
});
