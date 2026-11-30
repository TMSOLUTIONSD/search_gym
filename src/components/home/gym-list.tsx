"use client";

import { Heart } from "lucide-react";
import { LinkPending } from "@/components/link-pending";
import { useTranslations } from "next-intl";
import { LevelIcon, OccupancyRing, usePercent } from "@/components/level";
import { Link } from "@/i18n/navigation";
import type { GymListItem } from "@/lib/data/gyms";
import { useFavorites } from "@/lib/favorites";
import { cn } from "@/lib/utils";
import { useDistance } from "./use-distance";

const LEVEL_INK = {
  green: "text-level-green-ink",
  yellow: "text-level-yellow-ink",
  red: "text-level-red-ink",
  stale: "text-level-gray-ink",
} as const;

export function GymList({ gyms, emptyText }: { gyms: GymListItem[]; emptyText: string }) {
  const t = useTranslations("List");
  const tl = useTranslations("Level");
  const pct = usePercent();
  const distance = useDistance();
  const { isFavorite } = useFavorites();

  if (gyms.length === 0) {
    return <p className="metal-card rounded-[1.375rem] p-5 text-muted-foreground">{emptyText}</p>;
  }

  return (
    <ul className="metal-card grid grid-cols-[minmax(0,1fr)] overflow-hidden rounded-[1.375rem]">
      {gyms.map((g, i) => (
        <li key={g.slug} className={cn(i > 0 && "border-t border-border/80")}>
          <Link
            href={`/gym/${g.slug}`}
            prefetch={false}
            className="flex items-center gap-3.5 px-4 py-3 transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
          >
            <OccupancyRing level={g.level} pct={g.pct} size={50} stroke={7}>
              <span className="text-[0.8125rem] font-bold">{g.pct === null ? "—" : pct(g.pct)}</span>
            </OccupancyRing>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5">
                <span className="truncate text-[1.0625rem] font-semibold tracking-tight">{g.name}</span>
                {isFavorite(g.slug) && (
                  <Heart className="size-3.5 shrink-0 fill-level-red text-level-red" aria-label={t("favorite")} />
                )}
              </span>
              <span className="mt-0.5 block truncate text-sm text-muted-foreground">
                {g.district} · {g.city}
                {g.distanceM !== null && <> · {t("distance", { distance: distance(g.distanceM) })}</>}
              </span>
              <span className={cn("mt-0.5 flex items-center gap-1 text-[0.8125rem] font-semibold", LEVEL_INK[g.level])}>
                <LevelIcon level={g.level} className="size-3.5" />
                {tl(g.level)}
              </span>
            </span>
            <LinkPending />
          </Link>
        </li>
      ))}
    </ul>
  );
}
