import { describe, expect, it } from "vitest";
import {
  computeGymStatus,
  computeOccupancyPct,
  isStale,
  levelWithHysteresis,
  rawLevel,
  windowAverage,
  zoneDisplayLevel,
} from "./levels";

const T0 = Date.parse("2026-11-29T10:00:00Z");
const min = 60_000;

describe("computeOccupancyPct", () => {
  it("applies the correction factor and capacity", () => {
    expect(computeOccupancyPct(12, 1, 20)).toBe(60);
    expect(computeOccupancyPct(10, 1.2, 20)).toBe(60);
    expect(computeOccupancyPct(7, 1, 30)).toBe(23.3);
  });
  it("caps at 100", () => {
    expect(computeOccupancyPct(40, 1.5, 20)).toBe(100);
  });
  it("is 0 for an empty zone", () => {
    expect(computeOccupancyPct(0, 1.3, 20)).toBe(0);
  });
  it("rejects invalid input", () => {
    expect(() => computeOccupancyPct(1, 1, 0)).toThrow();
    expect(() => computeOccupancyPct(-1, 1, 10)).toThrow();
    expect(() => computeOccupancyPct(1, 0, 10)).toThrow();
  });
});

describe("rawLevel (default thresholds)", () => {
  it.each([
    [0, "green"], [30, "green"], [30.9, "green"],
    [31, "yellow"], [50, "yellow"], [69.9, "yellow"],
    [70, "red"], [100, "red"],
  ] as const)("%s%% → %s", (pct, level) => {
    expect(rawLevel(pct)).toBe(level);
  });
  it("uses per-zone thresholds", () => {
    expect(rawLevel(25, { yellow: 20, red: 50 })).toBe("yellow");
    expect(rawLevel(55, { yellow: 20, red: 50 })).toBe("red");
  });
});

describe("levelWithHysteresis", () => {
  it("without history behaves like rawLevel", () => {
    expect(levelWithHysteresis(29, null)).toBe("green");
    expect(levelWithHysteresis(31, undefined)).toBe("yellow");
  });
  it("goes up as soon as the threshold is reached", () => {
    expect(levelWithHysteresis(31, "green")).toBe("yellow");
    expect(levelWithHysteresis(70, "yellow")).toBe("red");
    expect(levelWithHysteresis(85, "green")).toBe("red");
  });
  it("stays up until 3 points below the threshold", () => {
    expect(levelWithHysteresis(69, "red")).toBe("red");
    expect(levelWithHysteresis(67, "red")).toBe("red");
    expect(levelWithHysteresis(66.9, "red")).toBe("yellow");
    expect(levelWithHysteresis(30, "yellow")).toBe("yellow");
    expect(levelWithHysteresis(28, "yellow")).toBe("yellow");
    expect(levelWithHysteresis(27.9, "yellow")).toBe("green");
  });
  it("can drop two levels at once when far enough below", () => {
    expect(levelWithHysteresis(20, "red")).toBe("green");
    expect(levelWithHysteresis(29, "red")).toBe("yellow");
  });
  it("does not flicker around a threshold", () => {
    const series = [69, 70, 68, 71, 69, 67.5, 66];
    let prev: ReturnType<typeof levelWithHysteresis> | null = null;
    const out = series.map((p) => (prev = levelWithHysteresis(p, prev)));
    expect(out).toEqual(["yellow", "red", "red", "red", "red", "red", "yellow"]);
  });
  it("respects custom thresholds", () => {
    const t = { yellow: 40, red: 80 };
    expect(levelWithHysteresis(78, "red", t)).toBe("red");
    expect(levelWithHysteresis(76, "red", t)).toBe("yellow");
  });
});

describe("windowAverage", () => {
  it("averages only the last 5 minutes ending at the newest reading", () => {
    const readings = [
      { ts: T0 - 10 * min, pct: 90 }, // outside
      { ts: T0 - 5 * min, pct: 90 }, // boundary: excluded (window is open on the left)
      { ts: T0 - 4 * min, pct: 40 },
      { ts: T0 - 2 * min, pct: 50 },
      { ts: T0, pct: 60 },
    ];
    expect(windowAverage(readings)).toBe(50);
  });
  it("returns the single value with one reading", () => {
    expect(windowAverage([{ ts: new Date(T0).toISOString(), pct: 42.5 }])).toBe(42.5);
  });
  it("returns null without readings", () => {
    expect(windowAverage([])).toBeNull();
  });
});

describe("isStale / zoneDisplayLevel", () => {
  it("is fresh up to 15 minutes", () => {
    expect(isStale(T0 - 15 * min, T0)).toBe(false);
    expect(isStale(T0 - 15 * min - 1, T0)).toBe(true);
    expect(isStale(null, T0)).toBe(true);
  });
  it("shows grey when stale", () => {
    expect(zoneDisplayLevel("red", T0 - 16 * min, T0)).toBe("stale");
    expect(zoneDisplayLevel("red", T0 - 1 * min, T0)).toBe("red");
    expect(zoneDisplayLevel(null, T0, T0)).toBe("stale");
  });
});

describe("computeGymStatus", () => {
  it("weights zones by capacity", () => {
    const status = computeGymStatus(
      [
        { capacity: 10, pct: 90, lastTs: T0 },
        { capacity: 30, pct: 10, lastTs: T0 },
      ],
      T0,
    );
    expect(status).toEqual({ pct: 30, level: "green" });
  });
  it("uses the same thresholds as zones", () => {
    expect(computeGymStatus([{ capacity: 20, pct: 60, lastTs: T0 }], T0).level).toBe("yellow");
    expect(computeGymStatus([{ capacity: 20, pct: 70, lastTs: T0 }], T0).level).toBe("red");
  });
  it("ignores stale zones", () => {
    const status = computeGymStatus(
      [
        { capacity: 20, pct: 80, lastTs: T0 },
        { capacity: 100, pct: 0, lastTs: T0 - 60 * min },
      ],
      T0,
    );
    expect(status).toEqual({ pct: 80, level: "red" });
  });
  it("is stale when every zone is stale or empty", () => {
    expect(computeGymStatus([{ capacity: 20, pct: 50, lastTs: T0 - 20 * min }], T0)).toEqual({ pct: null, level: "stale" });
    expect(computeGymStatus([], T0)).toEqual({ pct: null, level: "stale" });
    expect(computeGymStatus([{ capacity: 20, pct: null, lastTs: null }], T0).level).toBe("stale");
  });
  it("never returns a people count", () => {
    const status = computeGymStatus([{ capacity: 20, pct: 50, lastTs: T0 }], T0);
    expect(Object.keys(status).sort()).toEqual(["level", "pct"]);
  });
});
