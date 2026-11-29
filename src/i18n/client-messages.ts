import type { AbstractIntlMessages } from "next-intl";

/** Namespaces used by client components on public pages. */
export const PUBLIC_NAMESPACES = [
  "Header", "Common", "Level", "ZoneKind", "Gym", "Zones", "Peak",
  "Search", "Near", "Map", "List", "NotFound", "Error",
] as const;

/** Admin pages also need the editor strings. */
export const ADMIN_NAMESPACES = [...PUBLIC_NAMESPACES, "Admin"] as const;

export function pickMessages(all: AbstractIntlMessages, namespaces: readonly string[]): AbstractIntlMessages {
  return Object.fromEntries(namespaces.filter((n) => n in all).map((n) => [n, all[n]]));
}
