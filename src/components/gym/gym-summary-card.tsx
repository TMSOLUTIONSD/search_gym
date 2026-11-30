"use client";

import { ChevronRight, MapPin, Navigation, RefreshCw } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { LEVEL_STYLES, LevelIcon, LevelLegend, OccupancyRing, usePercent } from "@/components/level";
import type { GymListItem, GymView } from "@/lib/data/gyms";
import { cn } from "@/lib/utils";
import { FavoriteButton } from "./favorite-button";
import { GymSwitcher } from "./gym-switcher";

interface Props {
  gym: GymView;
  gyms: GymListItem[];
  now: number | null;
  /** ms until the next expected reading, null before hydration. */
  remainingMs: number | null;
  refreshing: boolean;
  refreshError: boolean;
  onRefresh: () => void;
}

function formatCountdown(ms: number) {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function GymSummaryCard({ gym, gyms, now, remainingMs, refreshing, refreshError, onRefresh }: Props) {
  const t = useTranslations("Gym");
  const tl = useTranslations("Level");
  const format = useFormatter();
  const pct = usePercent();
  const styles = LEVEL_STYLES[gym.level];
  const directions = `https://www.google.com/maps/dir/?api=1&destination=${gym.lat},${gym.lng}`;
  const waiting = remainingMs !== null && remainingMs <= 0;
  // With stale data (e.g. the source is off) there is no "next update" to count down to.
  const stale = gym.level === "stale";

  return (
    <div className="flex flex-col gap-4">
      {/* Title */}
      <section aria-labelledby="gym-name" className="px-1">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-x-2 text-[0.8125rem] font-semibold tracking-wide text-primary uppercase">
              <span>{t("activeBadge", { city: gym.city })}</span>
              <span className="font-medium tracking-normal text-muted-foreground normal-case">{gym.district}</span>
            </p>
            <h1
              id="gym-name"
              className="mt-1 font-heading text-[2.125rem] leading-[1.08] font-extrabold tracking-[-0.025em] break-words"
            >
              {gym.name}
            </h1>
          </div>
          <FavoriteButton slug={gym.slug} name={gym.name} className="mt-1" />
        </div>
        <p className="mt-2 flex items-start gap-1.5 text-[0.9375rem] text-muted-foreground">
          <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {gym.address}
        </p>
      </section>

      {/* Overall occupancy */}
      <section className="metal-dark flex flex-col items-center gap-4 rounded-[1.75rem] px-5 pt-5 pb-5">
        <p className="w-full text-[0.9375rem] font-semibold">
          {gym.pct === null ? t("overallUnknown") : t("overall", { value: pct(gym.pct) })}
        </p>
        <OccupancyRing level={gym.level} pct={gym.pct} size={208} stroke={22} track="rgb(255 255 255 / 0.1)" bezel>
          <span className="text-[3.25rem] leading-none font-extrabold tracking-[-0.03em]" aria-hidden="true">
            {gym.pct === null ? "—" : pct(gym.pct)}
          </span>
        </OccupancyRing>
        <p
          className={cn(
            "gloss flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-center text-base font-bold transition-colors duration-700",
            styles.solid,
          )}
        >
          <LevelIcon level={gym.level} className="size-5" />
          {tl(gym.level)}
        </p>
        <LevelLegend dark className="w-full" />
        <p className="w-full text-center text-[0.8125rem] text-white/60" suppressHydrationWarning>
          {gym.lastTs && now
            ? t("estimatedAgo", { ago: format.relativeTime(new Date(gym.lastTs), now) })
            : gym.lastTs
              ? t("estimatedAgo", { ago: "…" })
              : t("estimatedNone")}
        </p>
      </section>

      {/* Updates, directions, switch gym */}
      <section className="metal-card overflow-hidden rounded-[1.375rem]">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <div className="min-w-0 flex-1 basis-52" aria-live="polite">
            <p className="flex items-center gap-1.5 text-[0.8125rem] text-muted-foreground">
              <RefreshCw className={cn("size-3.5 shrink-0", refreshing && "animate-spin")} aria-hidden="true" />
              {t("frequency")}
            </p>
            <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-[0.9375rem]">
              <span className="text-muted-foreground">{t("nextUpdate")}</span>
              <span className="font-mono text-[1.375rem] font-bold tabular-nums" suppressHydrationWarning>
                {stale ? "—" : remainingMs === null ? "–:––" : waiting ? t("updating") : formatCountdown(remainingMs)}
              </span>
            </p>
            {refreshError && <p className="mt-0.5 text-sm text-level-red-ink">{t("refreshError")}</p>}
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="btn-gloss h-9 shrink-0 rounded-full px-4 text-[0.9375rem] font-semibold transition-[filter] hover:brightness-110 disabled:opacity-60"
          >
            {t("refreshNow")}
          </button>
        </div>
        <a
          href={directions}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={t("directionsAria", { name: gym.name })}
          className="flex h-[3.25rem] items-center gap-3 border-t border-border/80 px-4 text-[1.0625rem] transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
        >
          <span className="gloss flex size-[30px] items-center justify-center rounded-lg bg-[#0a84ff]">
            <Navigation className="size-4 fill-white text-white" aria-hidden="true" />
          </span>
          <span className="flex-1">{t("directions")}</span>
          <ChevronRight className="size-5 text-[#c7c7cc]" aria-hidden="true" />
        </a>
        <div className="border-t border-border/80">
          <GymSwitcher gyms={gyms} currentSlug={gym.slug} />
        </div>
      </section>
    </div>
  );
}
