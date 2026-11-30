"use client";

import { useTranslations } from "next-intl";
import { LEVEL_STYLES, LevelIcon, useLevelLabel, usePercent } from "@/components/level";
import type { ZoneView } from "@/lib/data/gyms";
import { cn } from "@/lib/utils";

const LEVEL_INK = {
  green: "text-level-green-ink",
  yellow: "text-level-yellow-ink",
  red: "text-level-red-ink",
  stale: "text-level-gray-ink",
} as const;

export function ZoneCard({ zone, index }: { zone: ZoneView; index: number }) {
  const t = useTranslations("Zones");
  const tk = useTranslations("ZoneKind");
  const pct = usePercent();
  const levelLabel = useLevelLabel();
  const styles = LEVEL_STYLES[zone.level];
  const label = tk.has(zone.kind as never) ? tk(zone.kind as never) : zone.name;
  const value = zone.pct ?? 0;
  const thresholds = zone.thresholds;

  return (
    <article className="metal-card rounded-[1.375rem] p-4" aria-labelledby={`zone-${zone.id}`}>
      <div className="flex items-start justify-between gap-x-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-[0.08em] text-[#8e8e93] uppercase">
            {t("sector", { n: String(index + 1).padStart(2, "0") })}
          </p>
          <h3 id={`zone-${zone.id}`} className="mt-0.5 text-[1.0625rem] leading-snug font-semibold hyphens-auto">
            {label}
          </h3>
        </div>
        {zone.pct !== null && (
          <p className="shrink-0 text-[1.625rem] leading-none font-bold tracking-[-0.02em]">
            <span className="sr-only">{t("occupied", { value: pct(zone.pct) })}</span>
            <span aria-hidden="true">{pct(zone.pct)}</span>
          </p>
        )}
      </div>

      <div
        role="progressbar"
        aria-label={t("barLabel", { zone: label })}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={zone.pct === null ? undefined : Math.round(value)}
        aria-valuetext={zone.pct === null ? levelLabel("stale") : pct(value)}
        className="inset-well relative mt-4 h-2.5 w-full overflow-hidden rounded-full"
      >
        <div
          className={cn("gloss h-full rounded-full transition-[width,background-color] duration-700 ease-out", styles.bar)}
          style={{ width: `${zone.pct === null ? 0 : Math.max(2, value)}%` }}
        />
        {/* Where the colour changes (31 % / 70 % by default). */}
        <span className="absolute inset-y-0 w-0.5 bg-white/90" style={{ left: `${thresholds.yellow}%` }} aria-hidden="true" />
        <span className="absolute inset-y-0 w-0.5 bg-white/90" style={{ left: `${thresholds.red}%` }} aria-hidden="true" />
      </div>

      <p className={cn("mt-3 flex items-center gap-1.5 text-sm font-semibold transition-colors duration-700", LEVEL_INK[zone.level])}>
        <LevelIcon level={zone.level} />
        {levelLabel(zone.level, zone.thresholds)}
      </p>
    </article>
  );
}
