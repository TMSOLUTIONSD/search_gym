"use client";

import dynamic from "next/dynamic";
import { Clock } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { usePercent } from "@/components/level";
import { useNow } from "@/hooks/use-now";
import { ISO_DAYS, quietestWindow, type IsoDay, type PeakHoursData } from "@/lib/peak-hours";
import { localTime } from "@/lib/simulator/simulate";
import { cn } from "@/lib/utils";
import type { ChartPoint } from "./peak-chart";

function ChartLoading() {
  return <Skeleton className="h-[220px] w-full rounded-xl" />;
}
// Recharts is only needed once this section renders on the client.
const PeakChart = dynamic(() => import("./peak-chart"), { ssr: false, loading: ChartLoading });

const hh = (h: number) => `${String(h % 24).padStart(2, "0")}:00`;

export function PeakHours({ data, initialDay }: { data: PeakHoursData; initialDay: IsoDay }) {
  const t = useTranslations("Peak");
  const tk = useTranslations("ZoneKind");
  const format = useFormatter();
  const pct = usePercent();
  const now = useNow();
  const [day, setDay] = useState<IsoDay>(initialDay);
  const [seriesId, setSeriesId] = useState("gym");
  const sectionRef = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const local = now === null ? null : localTime(now, data.timezone);
  const today = (local?.isoDay ?? initialDay) as IsoDay;
  const currentHour = local && day === today ? Math.floor(local.minutes / 60) : null;

  const series = data.series.find((s) => s.id === seriesId) ?? data.series[0];
  const seriesLabel = (s: (typeof data.series)[number]) =>
    s.id === "gym" ? t("wholeGym") : s.kind && tk.has(s.kind as never) ? tk(s.kind as never) : s.id;
  const open = data.open[day];
  // 2024-01-01 is a Monday: used only to get localised weekday names.
  const dayName = (d: IsoDay, style: "short" | "long") =>
    format.dateTime(new Date(Date.UTC(2024, 0, d, 12)), { weekday: style, timeZone: "UTC" });

  const points = useMemo<ChartPoint[]>(() => {
    if (!open) return [];
    const values = series.days[day];
    return Array.from({ length: open[1] - open[0] }, (_, i) => {
      const hour = open[0] + i;
      return { hour, label: hh(hour), value: values[hour] ?? null };
    });
  }, [series, day, open]);

  const hasData = points.some((p) => p.value !== null);
  const quiet = hasData ? quietestWindow(series.days[day], open) : null;

  return (
    <section ref={sectionRef} aria-labelledby="peak-title">
      <div className="px-1">
        <h2 id="peak-title" className="font-heading text-[1.375rem] font-bold tracking-tight">
          {t("title")}
        </h2>
        <p className="mt-0.5 text-[0.9375rem] text-muted-foreground">{t("subtitle")}</p>
      </div>

      <div className="metal-card mt-3 rounded-[1.375rem] p-4 sm:p-5">
      <div className="flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-sm font-medium">
          {t("area")}
          <select
            value={seriesId}
            onChange={(e) => setSeriesId(e.target.value)}
            className="h-10 rounded-xl border-0 bg-secondary px-3 text-base font-medium"
          >
            {data.series.map((s) => (
              <option key={s.id} value={s.id}>
                {seriesLabel(s)}
              </option>
            ))}
          </select>
        </label>

        <fieldset>
          <legend className="mb-1 text-sm font-medium">{t("day")}</legend>
          <div className="grid grid-cols-7 gap-0.5 rounded-[0.6rem] bg-secondary p-0.5" role="radiogroup">
            {ISO_DAYS.map((d) => (
              <button
                key={d}
                type="button"
                role="radio"
                aria-checked={d === day}
                aria-label={`${dayName(d, "long")}${d === today ? ` (${t("today")})` : ""}`}
                onClick={() => setDay(d)}
                className={cn(
                  "relative flex h-9 items-center justify-center rounded-[0.45rem] text-[0.8125rem] font-medium capitalize transition-all",
                  d === day
                    ? "bg-card font-semibold shadow-[0_3px_8px_rgb(0_0_0/0.12),0_0_0_0.5px_rgb(0_0_0/0.04)]"
                    : "hover:bg-white/50",
                )}
              >
                {dayName(d, "short").replace(".", "")}
                {d === today && (
                  <span
                    className="absolute bottom-1 size-1 rounded-full bg-primary"
                    aria-hidden="true"
                  />
                )}
              </button>
            ))}
          </div>
        </fieldset>
      </div>

      <div className="mt-5 min-w-0 overflow-hidden" role="img" aria-label={t("chartLabel", { series: seriesLabel(series), day: dayName(day, "long") })}>
        {!open ? (
          <p className="rounded-xl bg-muted/50 p-6 text-center text-muted-foreground">{t("closed")}</p>
        ) : !hasData ? (
          <p className="rounded-xl bg-muted/50 p-6 text-center text-muted-foreground">{t("noData")}</p>
        ) : now === null || !visible ? (
          <ChartLoading />
        ) : (
          <PeakChart points={points} currentHour={currentHour} />
        )}
      </div>
      {currentHour !== null && open && currentHour >= open[0] && currentHour < open[1] && hasData && (
        <p className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
          <span className="inline-block size-2.5 rounded-sm border-[1.5px] border-foreground bg-level-yellow" aria-hidden="true" />
          {t("now")} · {hh(currentHour)}
        </p>
      )}

      {quiet && (
        <p className="mt-4 flex items-center gap-3 rounded-2xl bg-level-green-soft px-3.5 py-3 font-semibold text-level-green-ink">
          <span className="gloss flex size-[30px] shrink-0 items-center justify-center rounded-lg bg-level-green">
            <Clock className="size-4 text-[#0b3d1d]" aria-hidden="true" />
          </span>
          {t("quiet", { from: hh(quiet.from), to: hh(quiet.to) })}
        </p>
      )}

      {hasData && (
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer font-medium text-primary">
            {t("tableToggle")}
          </summary>
          <table className="mt-2 w-full text-left">
            <thead>
              <tr className="border-b text-muted-foreground">
                <th scope="col" className="py-1 font-medium">{t("hourCol")}</th>
                <th scope="col" className="py-1 text-right font-medium">{t("avgCol")}</th>
              </tr>
            </thead>
            <tbody>
              {points.map((p) => (
                <tr key={p.hour} className={cn("border-b last:border-0", p.hour === currentHour && "font-semibold")}>
                  <td className="py-1 font-mono">
                    {p.label}
                    {p.hour === currentHour && <span className="sr-only"> ({t("currentHour")})</span>}
                  </td>
                  <td className="py-1 text-right font-mono tabular-nums">{p.value === null ? "—" : pct(p.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
      </div>
    </section>
  );
}
