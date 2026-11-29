/**
 * Deterministic occupancy simulator.
 *
 * `simulate(zoneId, slotTs, seed, ctx)` is a PURE function: the same zone,
 * 5-minute slot and seed always give the same reading. That is what makes the
 * heartbeat (pg_cron) and the catch-up-on-read safe to run concurrently.
 */

export type ZoneKind =
  | "chest_back" | "legs" | "arms" | "core_cardio"
  | "cardio" | "free_weights" | "functional" | "machines";

/** ISO weekday "1" (Mon) … "7" (Sun) → ["HH:MM","HH:MM"] or null when closed. */
export type OpeningHours = Partial<Record<"1" | "2" | "3" | "4" | "5" | "6" | "7", [string, string] | null>>;

export interface SimulationContext {
  kind: ZoneKind;
  capacity: number;
  correctionFactor: number;
  timezone: string;
  openingHours: OpeningHours;
}

export interface SimulatedValue {
  /** Raw count as a camera would see it (before the correction factor). */
  peopleCount: number;
  confidence: number;
}

// ── deterministic randomness ────────────────────────────────────────────────

/** 32-bit FNV-1a hash of a string. */
function hash(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Uniform [0, 1) derived from the given parts. */
export function rand(...parts: (string | number)[]): number {
  // One round of mulberry32 to spread the hash bits.
  let t = (hash(parts.join("|")) + 0x6d2b79f5) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const DRIFT_KNOT_MS = 45 * 60 * 1000;

/** Smooth noise in [-1, 1]: random knots every 45 min, cosine-interpolated. */
function smoothNoise(seed: string, zoneId: string, ms: number): number {
  const k = Math.floor(ms / DRIFT_KNOT_MS);
  const f = (ms - k * DRIFT_KNOT_MS) / DRIFT_KNOT_MS;
  const a = rand(seed, zoneId, "drift", k) * 2 - 1;
  const b = rand(seed, zoneId, "drift", k + 1) * 2 - 1;
  const w = (1 - Math.cos(f * Math.PI)) / 2;
  return a * (1 - w) + b * w;
}

// ── local time ──────────────────────────────────────────────────────────────

const formatters = new Map<string, Intl.DateTimeFormat>();
const WEEKDAYS: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

export function localTime(ms: number, timezone: string): { isoDay: number; minutes: number } {
  let fmt = formatters.get(timezone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    });
    formatters.set(timezone, fmt);
  }
  const parts = Object.fromEntries(fmt.formatToParts(new Date(ms)).map((p) => [p.type, p.value]));
  return { isoDay: WEEKDAYS[parts.weekday], minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/** Minutes since opening and until closing, or null when the gym is closed. */
export function openWindow(
  ms: number, timezone: string, hours: OpeningHours,
): { sinceOpen: number; untilClose: number; isoDay: number; minutes: number } | null {
  const { isoDay, minutes } = localTime(ms, timezone);
  const today = hours[String(isoDay) as keyof OpeningHours];
  if (!today) return null;
  const open = toMinutes(today[0]);
  const close = toMinutes(today[1]);
  if (minutes < open || minutes >= close) return null;
  return { sinceOpen: minutes - open, untilClose: close - minutes, isoDay, minutes };
}

// ── demand model ────────────────────────────────────────────────────────────

interface Profile { morning: number; midday: number; evening: number; classes?: boolean }

const PROFILES: Record<ZoneKind, Profile> = {
  cardio:       { morning: 1.0,  midday: 0.45, evening: 0.75 },
  core_cardio:  { morning: 0.9,  midday: 0.4,  evening: 0.8 },
  chest_back:   { morning: 0.6,  midday: 0.35, evening: 1.0 },
  arms:         { morning: 0.55, midday: 0.35, evening: 0.95 },
  legs:         { morning: 0.6,  midday: 0.35, evening: 0.9 },
  free_weights: { morning: 0.55, midday: 0.4,  evening: 1.0 },
  machines:     { morning: 0.7,  midday: 0.45, evening: 0.9 },
  functional:   { morning: 0.45, midday: 0.25, evening: 0.7, classes: true },
};

/** Busier at the start of the week, quieter on Friday and weekends. */
const WEEKDAY_FACTOR = [0, 1.1, 1.05, 1.0, 0.97, 0.85, 0.75, 0.6];

const bump = (h: number, centre: number, width: number) =>
  Math.exp(-((h - centre) ** 2) / (2 * width * width));

/** Expected occupancy fraction (0–1+) for an open gym at local hour `h`. */
export function expectedOccupancy(kind: ZoneKind, isoDay: number, h: number): number {
  const p = PROFILES[kind];
  const weekend = isoDay >= 6;
  let v: number;
  if (weekend) {
    v = 0.1 + 0.75 * bump(h, 11, 1.6) * Math.max(p.morning, p.evening) + 0.35 * bump(h, 18.5, 1.3) * p.evening;
  } else {
    // Peaks 7–9 h and 18–21 h, valley at midday, near empty late at night.
    v = 0.08
      + 0.8 * bump(h, 8, 0.9) * p.morning
      + 0.3 * bump(h, 13.5, 1.2) * p.midday
      + 0.95 * bump(h, 19.5, 1.2) * p.evening;
    if (h >= 22) v *= 0.6;
  }
  if (p.classes && !weekend && [9, 18, 19, 20].includes(Math.floor(h)) && h % 1 < 0.85) {
    v += 0.35; // group classes on the hour
  }
  return 0.9 * v * WEEKDAY_FACTOR[isoDay];
}

export function simulate(
  zoneId: string,
  slotTs: number,
  seed: string,
  ctx: SimulationContext,
): SimulatedValue {
  const confidence = Math.round((0.86 + 0.12 * rand(seed, zoneId, "conf", slotTs)) * 100) / 100;
  const win = openWindow(slotTs, ctx.timezone, ctx.openingHours);
  if (!win) return { peopleCount: 0, confidence };

  const h = win.minutes / 60;
  let frac = expectedOccupancy(ctx.kind, win.isoDay, h);
  // Ramp up after opening, wind down before closing.
  frac *= Math.min(1, (win.sinceOpen + 5) / 40) * Math.min(1, win.untilClose / 30);
  // Smooth drift (±18 %) and per-slot noise (±4 points).
  frac *= 1 + 0.18 * smoothNoise(seed, zoneId, slotTs);
  frac += (rand(seed, zoneId, "noise", slotTs) - 0.5) * 0.08;
  frac = Math.max(0, Math.min(1.05, frac));

  // The camera sees fewer people than are really there; the server multiplies
  // by the correction factor again when computing occupancy.
  const peopleCount = Math.round((frac * ctx.capacity) / ctx.correctionFactor);
  return { peopleCount, confidence };
}
