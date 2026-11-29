"use client";

import { useTranslations } from "next-intl";
import { LEVEL_STYLES, LevelIcon, LevelPill, useLevelLabel, usePercent } from "@/components/level";
import type { ZoneView } from "@/lib/data/gyms";
import { cn } from "@/lib/utils";

export function ZoneCard({ zone, index }: { zone: ZoneView; index: number }) {
  const t = useTranslations("Zones");
  const tk = useTranslations("ZoneKind");
  const pct = usePercent();
  const levelLabel = useLevelLabel();
  const styles = LEVEL_STYLES[zone.level];
  const label = tk.has(zone.kind as never) ? tk(zone.kind as never) : zone.name;
  const value = zone.pct ?? 0;

  return (
    <article className="rounded-2xl border bg-card p-5 shadow-xs" aria-labelledby={`zone-${zone.id}`}>
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0">
          <p className="text-xs font-medium tracking-[0.15em] text-muted-foreground uppercase">
            {t("sector", { n: String(index + 1).padStart(2, "0") })}
          </p>
          <h3 id={`zone-${zone.id}`} className="mt-1 text-lg leading-snug font-semibold hyphens-auto">
            {label}
          </h3>
        </div>
        {zone.pct !== null && (
          <LevelPill level={zone.level} className="mt-0.5 shrink-0 text-sm">
            {t("occupied", { value: pct(zone.pct) })}
          </LevelPill>
        )}
      </div>

      <div
        role="progressbar"
        aria-label={t("barLabel", { zone: label })}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={zone.pct === null ? undefined : Math.round(value)}
        aria-valuetext={zone.pct === null ? levelLabel("stale") : pct(value)}
        className="mt-5 h-2.5 w-full overflow-hidden rounded-full bg-muted"
      >
        <div
          className={cn("h-full rounded-full transition-[width,background-color] duration-700 ease-out", styles.bar)}
          style={{ width: `${zone.pct === null ? 0 : Math.max(2, value)}%` }}
        />
      </div>

      <p
        className={cn(
          "mt-5 flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-center text-sm font-semibold transition-colors duration-700",
          styles.solid,
        )}
      >
        <LevelIcon level={zone.level} />
        {levelLabel(zone.level, zone.thresholds)}
      </p>
    </article>
  );
}
