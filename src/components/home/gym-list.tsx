"use client";

import { ChevronRight, Heart } from "lucide-react";
import { useTranslations } from "next-intl";
import { LevelPill, usePercent } from "@/components/level";
import { Link } from "@/i18n/navigation";
import type { GymListItem } from "@/lib/data/gyms";
import { useFavorites } from "@/lib/favorites";
import { useDistance } from "./use-distance";

export function GymList({ gyms, emptyText }: { gyms: GymListItem[]; emptyText: string }) {
  const t = useTranslations("List");
  const tl = useTranslations("Level");
  const pct = usePercent();
  const distance = useDistance();
  const { isFavorite } = useFavorites();

  if (gyms.length === 0) {
    return <p className="rounded-2xl border bg-card p-5 text-muted-foreground">{emptyText}</p>;
  }

  return (
    <ul className="grid grid-cols-[minmax(0,1fr)] gap-3">
      {gyms.map((g) => (
        <li key={g.slug}>
          <Link
            href={`/gym/${g.slug}`}
            prefetch={false}
            className="flex items-center gap-3 rounded-2xl border bg-card p-4 shadow-xs transition-colors hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5">
                <span className="truncate font-semibold">{g.name}</span>
                {isFavorite(g.slug) && (
                  <Heart className="size-3.5 shrink-0 fill-level-red text-level-red" aria-label={t("favorite")} />
                )}
              </span>
              <span className="mt-0.5 block truncate text-sm text-muted-foreground">
                {g.district} · {g.city}
                {g.distanceM !== null && <> · {t("distance", { distance: distance(g.distanceM) })}</>}
              </span>
            </span>
            <LevelPill level={g.level} className="shrink-0">
              <span className="sr-only">{tl(g.level)}: </span>
              {g.pct === null ? "—" : pct(g.pct)}
            </LevelPill>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
