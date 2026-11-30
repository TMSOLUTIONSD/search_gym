"use client";

import { Bar, BarChart, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useTranslations } from "next-intl";
import { rawLevel, type Thresholds } from "@/lib/levels";
import { LevelIcon, usePercent } from "@/components/level";

/** Single series → one hue; the current hour is the darker step (validated pair). */
const BAR = "#5b86c9";
const BAR_NOW = "#24529f";
const INK_MUTED = "var(--muted-foreground)";
const GRID = "var(--border)";

export interface ChartPoint {
  hour: number;
  label: string;
  value: number | null;
}

export default function PeakChart({
  points,
  currentHour,
  thresholds,
}: {
  points: ChartPoint[];
  currentHour: number | null;
  /** Same thresholds as the series' card, so the tooltip never contradicts it. */
  thresholds: Thresholds;
}) {
  const t = useTranslations("Peak");
  const tl = useTranslations("Level");
  const pct = usePercent();
  const tickEvery = points.length > 12 ? 3 : 2;

  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={points} margin={{ top: 12, right: 4, bottom: 0, left: 0 }} barCategoryGap={2}>
        <YAxis
          domain={[0, 100]}
          ticks={[0, 50, 100]}
          tickFormatter={(v: number) => pct(v)}
          tick={{ fontSize: 11, fill: INK_MUTED }}
          axisLine={false}
          tickLine={false}
          width={46}
        />
        <XAxis
          dataKey="label"
          interval={0}
          tickFormatter={(label: string, i: number) => (points[i] && points[i].hour % tickEvery === 0 ? label : "")}
          tick={{ fontSize: 11, fill: INK_MUTED }}
          axisLine={{ stroke: GRID }}
          tickLine={false}
        />
        <ReferenceLine y={thresholds.yellow} stroke={GRID} strokeDasharray="4 4" />
        <ReferenceLine y={thresholds.red} stroke={GRID} strokeDasharray="4 4" />
        <Tooltip
          cursor={{ fill: "var(--muted)", opacity: 0.6 }}
          content={({ active, payload }) => {
            const p = active ? (payload?.[0]?.payload as ChartPoint | undefined) : undefined;
            if (!p || p.value === null) return null;
            const level = rawLevel(p.value, thresholds);
            return (
              <div className="rounded-lg border bg-popover px-3 py-2 text-sm shadow-md">
                <p className="font-mono font-semibold">{p.label}</p>
                <p className="flex items-center gap-1.5 text-muted-foreground">
                  <LevelIcon level={level} className="size-3.5" />
                  {t("tooltip", { value: pct(p.value) })} · {tl(level)}
                </p>
              </div>
            );
          }}
        />
        <Bar dataKey="value" radius={[5, 5, 2, 2]} isAnimationActive animationDuration={400} minPointSize={2}>
          {points.map((p) => (
            <Cell key={p.hour} fill={p.hour === currentHour ? BAR_NOW : BAR} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
