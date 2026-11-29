"use client";

import { CircleCheck, CircleHelp, OctagonAlert, TriangleAlert, type LucideIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { DEFAULT_THRESHOLDS, type DisplayLevel, type Thresholds } from "@/lib/levels";

/** Colour + icon per level. Colour is never the only cue: icon + text always accompany it. */
export const LEVEL_STYLES: Record<DisplayLevel, { solid: string; soft: string; bar: string; dot: string; icon: LucideIcon }> = {
  green: {
    solid: "bg-level-green text-white border-level-green",
    soft: "bg-level-green-soft text-level-green-ink border-level-green/40",
    bar: "bg-level-green",
    dot: "bg-level-green",
    icon: CircleCheck,
  },
  yellow: {
    solid: "bg-level-yellow text-level-yellow-ink border-level-yellow",
    soft: "bg-level-yellow-soft text-level-yellow-ink border-level-yellow/60",
    bar: "bg-level-yellow",
    dot: "bg-level-yellow",
    icon: TriangleAlert,
  },
  red: {
    solid: "bg-level-red text-white border-level-red",
    soft: "bg-level-red-soft text-level-red-ink border-level-red/40",
    bar: "bg-level-red",
    dot: "bg-level-red",
    icon: OctagonAlert,
  },
  stale: {
    solid: "bg-level-gray-soft text-level-gray-ink border-level-gray/40",
    soft: "bg-level-gray-soft text-level-gray-ink border-level-gray/40",
    bar: "bg-level-gray",
    dot: "bg-level-gray",
    icon: CircleHelp,
  },
};

export function levelRanges(t: Thresholds = DEFAULT_THRESHOLDS) {
  return {
    green: [0, t.yellow - 1] as const,
    yellow: [t.yellow, t.red - 1] as const,
    red: [t.red, 100] as const,
  };
}

export function LevelIcon({ level, className }: { level: DisplayLevel; className?: string }) {
  const Icon = LEVEL_STYLES[level].icon;
  return <Icon className={cn("size-4 shrink-0", className)} aria-hidden="true" />;
}

/** Formats an occupancy percentage in the current locale ("67 %", "67%"). */
export function usePercent() {
  const format = useFormatter();
  return (pct: number) => format.number(pct / 100, { style: "percent", maximumFractionDigits: 0 });
}

/** "Ocupación moderada (31–69 %)" */
export function useLevelLabel() {
  const t = useTranslations("Level");
  return (level: DisplayLevel, thresholds?: Thresholds) => {
    if (level === "stale") return t("stale");
    const [min, max] = levelRanges(thresholds)[level];
    return t("withRange", { label: t(level), min, max });
  };
}

/** Small pill with icon + text, e.g. "67 % ocupado". */
export function LevelPill({
  level,
  children,
  className,
}: {
  level: DisplayLevel;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-xs font-semibold tabular-nums transition-colors duration-700",
        LEVEL_STYLES[level].soft,
        className,
      )}
    >
      <LevelIcon level={level} className="size-3.5" />
      {children}
    </span>
  );
}

export function LevelLegend({ className }: { className?: string }) {
  const t = useTranslations("Level");
  const r = levelRanges();
  const items = [
    { level: "green" as const, color: t("legendGreen"), range: r.green },
    { level: "yellow" as const, color: t("legendYellow"), range: r.yellow },
    { level: "red" as const, color: t("legendRed"), range: r.red },
  ];
  return (
    <ul aria-label={t("legendTitle")} className={cn("grid grid-cols-1 gap-2 min-[380px]:grid-cols-3", className)}>
      {items.map((i) => (
        <li key={i.level} className="flex items-center gap-2 text-sm text-muted-foreground">
          <LevelIcon level={i.level} className={cn("size-4", {
            "text-level-green": i.level === "green",
            "text-level-yellow-ink": i.level === "yellow",
            "text-level-red": i.level === "red",
          })} />
          <span>{t("legendRange", { color: i.color, min: i.range[0], max: i.range[1] })}</span>
        </li>
      ))}
    </ul>
  );
}
