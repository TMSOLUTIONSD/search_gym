import "server-only";
import { timingSafeEqual } from "node:crypto";

/** Constant-time comparison against CRON_SECRET. False when unset. */
export function matchesCronSecret(candidate: string | null | undefined): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || !candidate) return false;
  const a = Buffer.from(candidate);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}
