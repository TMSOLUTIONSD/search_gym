/** Data cadence: one reading per zone every 5 minutes. */
export const SLOT_MS = 5 * 60 * 1000;

/** Start of the 5-minute block that contains `t`. */
export function slotFloor(t: Date | number): number {
  const ms = t instanceof Date ? t.getTime() : t;
  return Math.floor(ms / SLOT_MS) * SLOT_MS;
}

/** Slot starts in (fromExclusive, toInclusive], oldest first. */
export function slotsBetween(fromExclusive: number, toInclusive: number): number[] {
  const out: number[] = [];
  for (let s = slotFloor(fromExclusive) + SLOT_MS; s <= toInclusive; s += SLOT_MS) out.push(s);
  return out;
}
