"use client";

import { MapPin, RefreshCw } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { LEVEL_STYLES, LevelIcon, LevelLegend, usePercent } from "@/components/level";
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
    <section className="rounded-3xl border bg-card p-5 shadow-sm sm:p-7" aria-labelledby="gym-name">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
          <span className="rounded-full border border-primary/30 bg-level-green-soft px-3 py-1 text-xs font-semibold tracking-wide text-level-green-ink uppercase">
            {t("activeBadge", { city: gym.city })}
          </span>
          <span className="text-sm text-muted-foreground">{gym.district}</span>
        </div>
        <FavoriteButton slug={gym.slug} name={gym.name} />
      </div>

      <h1 id="gym-name" className="mt-3 text-3xl leading-tight font-bold tracking-tight break-words">
        {gym.name}
      </h1>
      <p className="mt-3 flex items-start gap-2 text-muted-foreground">
        <MapPin className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
        <span>
          {gym.address}{" "}
          <a
            href={directions}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t("directionsAria", { name: gym.name })}
            className="font-medium whitespace-nowrap text-primary underline underline-offset-4"
          >
            {t("directions")}
          </a>
        </span>
      </p>

      <div className="mt-5 flex items-center gap-2 rounded-xl border border-primary/25 bg-level-green-soft px-3 py-2 text-sm font-medium text-level-green-ink">
        <RefreshCw className={cn("size-4 shrink-0", refreshing && "animate-spin")} aria-hidden="true" />
        {t("frequency")}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-sm text-muted-foreground" aria-live="polite">
        <span className="flex items-center gap-2">
          <span className="size-2 rounded-full bg-level-green" aria-hidden="true" />
          {t("nextUpdate")}
          <span className="font-mono font-semibold text-foreground tabular-nums" suppressHydrationWarning>
            {stale ? "—" : remainingMs === null ? "–:––" : waiting ? t("updating") : formatCountdown(remainingMs)}
          </span>
        </span>
        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          className="font-medium text-foreground underline underline-offset-4 disabled:opacity-50"
        >
          {t("refreshNow")}
        </button>
        {refreshError && <span className="text-level-red-ink">{t("refreshError")}</span>}
      </div>

      <div className="mt-4">
        <GymSwitcher gyms={gyms} currentSlug={gym.slug} />
      </div>

      <hr className="my-6" />

      <p className="text-base font-medium">
        {gym.pct === null ? t("overallUnknown") : t("overall", { value: pct(gym.pct) })}
      </p>
      <p
        className={cn(
          "mt-3 flex items-center justify-center gap-3 rounded-2xl border px-4 py-6 text-center text-xl font-bold transition-colors duration-700",
          styles.solid,
        )}
      >
        <LevelIcon level={gym.level} className="size-6" />
        {tl(gym.level)}
      </p>

      <div className="mt-4 rounded-xl border bg-muted/40 p-4">
        <LevelLegend />
        <p className="mt-3 text-sm text-muted-foreground" suppressHydrationWarning>
          {gym.lastTs && now
            ? t("estimatedAgo", { ago: format.relativeTime(new Date(gym.lastTs), now) })
            : gym.lastTs
              ? t("estimatedAgo", { ago: "…" })
              : t("estimatedNone")}
        </p>
      </div>
    </section>
  );
}
