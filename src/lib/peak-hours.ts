/**
 * Peak-hours logic (pure). Hourly averages come from the `peak_hours` SQL
 * function; missing hours are null and are simply skipped, so gaps in the
 * history never break the chart.
 */
import { DEFAULT_THRESHOLDS, type Thresholds } from "@/lib/levels";
import type { OpeningHours } from "@/lib/simulator/simulate";

export type Hourly = (number | null)[]; // 24 slots, local hours 0–23
export type IsoDay = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export const ISO_DAYS: IsoDay[] = [1, 2, 3, 4, 5, 6, 7];

export interface PeakSeries {
  /** "gym" or a zone id */
  id: string;
  kind: string | null;
  sortOrder: number;
  /** Level thresholds of this series: the zone's own, or the defaults for the whole gym (as on the gym card). */
  thresholds: Thresholds;
  days: Record<IsoDay, Hourly>;
}

export interface PeakHoursData {
  timezone: string;
  /** [firstHour, lastHourExclusive] the gym is open each day, or null when closed. */
  open: Record<IsoDay, [number, number] | null>;
  series: PeakSeries[];
}

const empty = (): Hourly => Array.from({ length: 24 }, () => null);

/** Hours that overlap the opening window: 06:30–22:30 → [6, 23). */
export function openHourRange(hours: [string, string] | null | undefined): [number, number] | null {
  if (!hours) return null;
  const oh = Number(hours[0].split(":")[0]);
  const [ch, cm] = hours[1].split(":").map(Number);
  const start = oh;
  const end = cm > 0 ? ch + 1 : ch;
  return end > start ? [start, Math.min(24, end)] : null;
}

export function openRanges(openingHours: OpeningHours): PeakHoursData["open"] {
  return Object.fromEntries(
    ISO_DAYS.map((d) => [d, openHourRange(openingHours[String(d) as keyof OpeningHours])]),
  ) as PeakHoursData["open"];
}

/** Capacity-weighted mean per hour, ignoring zones without data in that hour. */
export function weightedHourly(zones: { capacity: number; hourly: Hourly }[]): Hourly {
  return Array.from({ length: 24 }, (_, h) => {
    let sum = 0;
    let cap = 0;
    for (const z of zones) {
      const v = z.hourly[h];
      if (v === null || v === undefined) continue;
      sum += v * z.capacity;
      cap += z.capacity;
    }
    return cap > 0 ? Math.round((sum / cap) * 10) / 10 : null;
  });
}

/**
 * Lowest-average window of `size` consecutive open hours with data, used for
 * "Usually quieter between X and Y". Ties go to the earliest window.
 */
export function quietestWindow(
  values: Hourly,
  open: [number, number] | null,
  size = 2,
): { from: number; to: number } | null {
  if (!open) return null;
  const [start, end] = open;
  const width = Math.min(size, end - start);
  let best: { from: number; to: number; avg: number } | null = null;
  for (let h = start; h + width <= end; h++) {
    const slice = values.slice(h, h + width);
    if (slice.some((v) => v === null || v === undefined)) continue;
    const avg = (slice as number[]).reduce((a, b) => a + b, 0) / width;
    if (!best || avg < best.avg) best = { from: h, to: h + width, avg };
  }
  return best && { from: best.from, to: best.to };
}

export interface ZoneDayRow {
  zone_id: string;
  isodow: number;
  hourly: (number | string | null)[];
}

/** Builds per-zone series plus the gym series from the SQL rows. */
export interface PeakZone {
  id: string;
  kind: string;
  capacity: number;
  sort_order: number;
  threshold_yellow?: number | null;
  threshold_red?: number | null;
}

export function buildSeries(rows: ZoneDayRow[], zones: PeakZone[]): PeakSeries[] {
  const byZone = new Map<string, Record<IsoDay, Hourly>>();
  for (const z of zones) {
    byZone.set(z.id, Object.fromEntries(ISO_DAYS.map((d) => [d, empty()])) as Record<IsoDay, Hourly>);
  }
  for (const r of rows) {
    const days = byZone.get(r.zone_id);
    if (!days || r.isodow < 1 || r.isodow > 7) continue;
    days[r.isodow as IsoDay] = r.hourly.map((v) => (v === null ? null : Number(v)));
  }
  const gymDays = Object.fromEntries(
    ISO_DAYS.map((d) => [
      d,
      weightedHourly(zones.map((z) => ({ capacity: z.capacity, hourly: byZone.get(z.id)![d] }))),
    ]),
  ) as Record<IsoDay, Hourly>;
  return [
    { id: "gym", kind: null, sortOrder: 0, thresholds: DEFAULT_THRESHOLDS, days: gymDays },
    ...zones
      .slice()
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((z) => ({
        id: z.id,
        kind: z.kind,
        sortOrder: z.sort_order,
        thresholds: {
          yellow: z.threshold_yellow ?? DEFAULT_THRESHOLDS.yellow,
          red: z.threshold_red ?? DEFAULT_THRESHOLDS.red,
        },
        days: byZone.get(z.id)!,
      })),
  ];
}

/** ISO weekday of "now" in the given timezone. */
export function todayIn(timezone: string, now: number = Date.now()): IsoDay {
  const fmt = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, weekday: "short" });
  const map: Record<string, IsoDay> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };
  return map[fmt.format(new Date(now))] ?? 1;
}
