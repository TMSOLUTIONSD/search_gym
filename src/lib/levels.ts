/**
 * Occupancy level logic. Pure functions, no I/O — shared by the ingestion
 * path (server) and the UI. Mirrored by the `gym_status` SQL view.
 */

export type Level = "green" | "yellow" | "red";
export type DisplayLevel = Level | "stale";

export interface Thresholds {
  /** First percentage that counts as yellow (default 31). */
  yellow: number;
  /** First percentage that counts as red (default 70). */
  red: number;
}

export const DEFAULT_THRESHOLDS: Thresholds = { yellow: 31, red: 70 };
/** Points below a threshold needed to step DOWN a level (anti-flicker). */
export const HYSTERESIS_POINTS = 3;
/** Window whose readings are averaged into the displayed value. */
export const DISPLAY_WINDOW_MS = 5 * 60 * 1000;
/** Older than this, a zone is shown grey ("no recent data"). */
export const STALE_AFTER_MS = 15 * 60 * 1000;

const RANK: Record<Level, number> = { green: 0, yellow: 1, red: 2 };

/** occupancy_pct = min(100, people × correction / capacity × 100), 1 decimal. */
export function computeOccupancyPct(
  peopleCount: number,
  correctionFactor: number,
  capacity: number,
): number {
  if (!(capacity > 0)) throw new RangeError("capacity must be > 0");
  if (!(peopleCount >= 0)) throw new RangeError("peopleCount must be >= 0");
  if (!(correctionFactor > 0)) throw new RangeError("correctionFactor must be > 0");
  const pct = ((peopleCount * correctionFactor) / capacity) * 100;
  return Math.round(Math.min(100, pct) * 10) / 10;
}

/** Level without memory: crossing a threshold is enough. */
export function rawLevel(pct: number, t: Thresholds = DEFAULT_THRESHOLDS): Level {
  if (pct >= t.red) return "red";
  if (pct >= t.yellow) return "yellow";
  return "green";
}

/**
 * Level with hysteresis. Going UP only needs the threshold to be reached;
 * going DOWN needs the value to fall below (threshold − 3 points).
 */
export function levelWithHysteresis(
  pct: number,
  previous: Level | null | undefined,
  t: Thresholds = DEFAULT_THRESHOLDS,
  h: number = HYSTERESIS_POINTS,
): Level {
  const raw = rawLevel(pct, t);
  if (!previous || RANK[raw] >= RANK[previous]) return raw;
  if (previous === "red" && pct >= t.red - h) return "red";
  if (pct >= t.yellow - h) return "yellow";
  return "green";
}

export interface TimedValue {
  ts: Date | string | number;
  pct: number;
}

const toMs = (ts: Date | string | number) =>
  ts instanceof Date ? ts.getTime() : typeof ts === "number" ? ts : Date.parse(ts);

/**
 * Mean of the readings in the window (end − 5 min, end], where `end` is the
 * newest reading. Returns null when there are no readings.
 */
export function windowAverage(
  readings: TimedValue[],
  windowMs: number = DISPLAY_WINDOW_MS,
): number | null {
  if (readings.length === 0) return null;
  const end = Math.max(...readings.map((r) => toMs(r.ts)));
  const inWindow = readings.filter((r) => {
    const ms = toMs(r.ts);
    return ms > end - windowMs && ms <= end;
  });
  const avg = inWindow.reduce((s, r) => s + r.pct, 0) / inWindow.length;
  return Math.round(avg * 10) / 10;
}

export function isStale(
  lastTs: Date | string | number | null | undefined,
  now: Date | number = Date.now(),
  staleAfterMs: number = STALE_AFTER_MS,
): boolean {
  if (lastTs === null || lastTs === undefined) return true;
  const nowMs = now instanceof Date ? now.getTime() : now;
  return nowMs - toMs(lastTs) > staleAfterMs;
}

export interface ZoneSnapshot {
  capacity: number;
  /** Displayed (window-averaged) occupancy, or null with no data. */
  pct: number | null;
  lastTs: Date | string | number | null;
}

export interface GymStatus {
  /** Capacity-weighted occupancy of fresh zones; null when all are stale. */
  pct: number | null;
  level: DisplayLevel;
}

/**
 * Overall gym level: capacity-weighted mean of the zones that are not stale,
 * with the default thresholds. Never exposes a people count.
 */
export function computeGymStatus(
  zones: ZoneSnapshot[],
  now: Date | number = Date.now(),
  t: Thresholds = DEFAULT_THRESHOLDS,
): GymStatus {
  let weighted = 0;
  let capacity = 0;
  for (const z of zones) {
    if (z.pct === null || isStale(z.lastTs, now)) continue;
    weighted += z.pct * z.capacity;
    capacity += z.capacity;
  }
  if (capacity === 0) return { pct: null, level: "stale" };
  const pct = Math.round((weighted / capacity) * 10) / 10;
  return { pct, level: rawLevel(pct, t) };
}

/** Display level for a zone: its stored level, or "stale" when too old. */
export function zoneDisplayLevel(
  level: Level | null | undefined,
  lastTs: Date | string | number | null | undefined,
  now: Date | number = Date.now(),
): DisplayLevel {
  if (!level || isStale(lastTs, now)) return "stale";
  return level;
}
