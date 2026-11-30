"use client";

import { CircleCheck, CircleHelp, OctagonAlert, TriangleAlert, type LucideIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { DEFAULT_THRESHOLDS, type DisplayLevel, type Thresholds } from "@/lib/levels";

/** Colour + icon per level. Colour is never the only cue: icon + text always accompany it. */
export const LEVEL_STYLES: Record<DisplayLevel, { solid: string; soft: string; bar: string; dot: string; icon: LucideIcon }> = {
  green: {
    solid: "bg-level-green text-[#0b3d1d] border-level-green",
    soft: "bg-level-green-soft text-level-green-ink border-level-green/40",
    bar: "bg-level-green",
    dot: "bg-level-green",
    icon: CircleCheck,
  },
  yellow: {
    solid: "bg-level-yellow text-[#3d2e00] border-level-yellow",
    soft: "bg-level-yellow-soft text-level-yellow-ink border-level-yellow/60",
    bar: "bg-level-yellow",
    dot: "bg-level-yellow",
    icon: TriangleAlert,
  },
  red: {
    solid: "bg-[#d70015] text-white border-[#d70015]",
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

export function LevelLegend({ className, dark = false }: { className?: string; dark?: boolean }) {
  const t = useTranslations("Level");
  const r = levelRanges();
  const items = [
    { level: "green" as const, color: t("legendGreen"), range: r.green },
    { level: "yellow" as const, color: t("legendYellow"), range: r.yellow },
    { level: "red" as const, color: t("legendRed"), range: r.red },
  ];
  if (dark) {
    // Compact variant for the dark card: colour bar, then name and range on two lines.
    return (
      <ul aria-label={t("legendTitle")} className={cn("grid grid-cols-3 gap-2", className)}>
        {items.map((i) => (
          <li key={i.level} className="flex min-w-0 flex-col gap-1.5 text-xs text-white/75">
            <span className={cn("gloss h-1 rounded-full", LEVEL_STYLES[i.level].bar)} aria-hidden="true" />
            <span className="flex items-center gap-1 font-semibold text-white/90">
              <LevelIcon level={i.level} className={cn("size-3.5", { "text-level-green": i.level === "green", "text-level-yellow": i.level === "yellow", "text-level-red": i.level === "red" })} />
              {i.color}
            </span>
            <span className="tabular-nums">{t("legendRangeShort", { min: i.range[0], max: i.range[1] })}</span>
          </li>
        ))}
      </ul>
    );
  }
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

/** Stroke colour of each level for SVG rings (CSS variables from globals.css). */
export const LEVEL_STROKE: Record<DisplayLevel, { fill: string; track: string }> = {
  green: { fill: "var(--level-green)", track: "var(--level-green-soft)" },
  yellow: { fill: "var(--level-yellow)", track: "var(--level-yellow-soft)" },
  red: { fill: "var(--level-red)", track: "var(--level-red-soft)" },
  stale: { fill: "var(--level-gray)", track: "var(--level-gray-soft)" },
};

/**
 * Activity-ring style gauge (decorative: the value is always also given as text
 * by the caller). `track` overrides the ring background (e.g. on dark cards).
 */
export function OccupancyRing({
  level,
  pct,
  size,
  stroke,
  track,
  bezel = false,
  className,
  children,
}: {
  level: DisplayLevel;
  pct: number | null;
  size: number;
  stroke: number;
  track?: string;
  /** Chrome bezel around the ring (matches the logo rim). */
  bezel?: boolean;
  className?: string;
  children?: React.ReactNode;
}) {
  const r = (size - stroke) / 2 - (bezel ? 6 : 0);
  const c = 2 * Math.PI * r;
  const value = pct === null ? 0 : Math.min(100, Math.max(0, pct));
  const colors = LEVEL_STROKE[level];
  const id = `metal-${size}`;
  return (
    <span className={cn("relative inline-flex shrink-0", className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        {bezel && (
          <>
            <defs>
              <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#f4f6f8" />
                <stop offset="0.25" stopColor="#8e949b" />
                <stop offset="0.5" stopColor="#ffffff" />
                <stop offset="0.75" stopColor="#6f757c" />
                <stop offset="1" stopColor="#d9dce0" />
              </linearGradient>
            </defs>
            <circle cx={size / 2} cy={size / 2} r={size / 2 - 2} fill="none" stroke={`url(#${id})`} strokeWidth={3} />
            <circle cx={size / 2} cy={size / 2} r={r - stroke / 2 - 4} fill="none" stroke={`url(#${id})`} strokeWidth={1.5} opacity={0.7} />
          </>
        )}
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track ?? colors.track} strokeWidth={stroke} />
        {/* No arc at 0 % (a round cap would draw a stray dot). */}
        {value > 0 && <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={colors.fill}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${(c * value) / 100} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          className="transition-[stroke-dasharray,stroke] duration-700 ease-out"
        />}
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center">{children}</span>
    </span>
  );
}
