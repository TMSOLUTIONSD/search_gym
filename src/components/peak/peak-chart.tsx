"use client";

import { Bar, BarChart, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useTranslations } from "next-intl";
import { rawLevel } from "@/lib/levels";
import { LevelIcon, usePercent } from "@/components/level";

/** Bars take the traffic-light colour of their level; the current hour is full strength. */
// SVG fill/stroke attributes do not resolve CSS variables: same values as globals.css.
const LEVEL_FILL = { green: "#34c759", yellow: "#ffcc00", red: "#ff3b30" } as const;
const INK_MUTED = "var(--muted-foreground)";
const GRID = "var(--border)";

export interface ChartPoint {
  hour: number;
  label: string;
  value: number | null;
}

export default function PeakChart({ points, currentHour }: { points: ChartPoint[]; currentHour: number | null }) {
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
        <ReferenceLine y={31} stroke={GRID} strokeDasharray="4 4" />
        <ReferenceLine y={70} stroke={GRID} strokeDasharray="4 4" />
        <Tooltip
          cursor={{ fill: "var(--muted)", opacity: 0.6 }}
          content={({ active, payload }) => {
            const p = active ? (payload?.[0]?.payload as ChartPoint | undefined) : undefined;
            if (!p || p.value === null) return null;
            const level = rawLevel(p.value);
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
            <Cell
              key={p.hour}
              fill={p.value === null ? "#efeff4" : LEVEL_FILL[rawLevel(p.value)]}
              fillOpacity={currentHour === null || p.hour === currentHour ? 1 : 0.45}
              stroke={p.hour === currentHour ? "#1d1d1f" : "none"}
              strokeWidth={p.hour === currentHour ? 1.5 : 0}
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
