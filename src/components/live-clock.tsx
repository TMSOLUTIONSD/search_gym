"use client";

import { useFormatter } from "next-intl";
import { useSyncExternalStore } from "react";
import { CalendarDays, Clock } from "lucide-react";

function subscribe(onChange: () => void) {
  const id = window.setInterval(onChange, 1000);
  return () => window.clearInterval(id);
}
const getSnapshot = () => Math.floor(Date.now() / 1000);
const getServerSnapshot = () => null;

/** Date + ticking clock. Renders placeholders on the server to avoid hydration mismatches. */
export function LiveClock({ liveLabel }: { liveLabel: string }) {
  const seconds = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const format = useFormatter();
  const now = seconds === null ? null : new Date(seconds * 1000);

  return (
    <div className="flex min-w-0 items-center gap-1.5 rounded-xl border bg-card px-2.5 py-2 text-sm shadow-xs min-[400px]:gap-2 min-[400px]:px-3">
      <span className="relative flex size-2.5" aria-hidden="true">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-level-green opacity-60" />
        <span className="relative inline-flex size-2.5 rounded-full bg-level-green" />
      </span>
      <span className="sr-only">{liveLabel}</span>
      <CalendarDays className="hidden size-4 text-muted-foreground min-[400px]:block" aria-hidden="true" />
      <span className="min-w-[5.5ch] whitespace-nowrap">
        {now ? format.dateTime(now, { weekday: "short", day: "numeric" }) : "—"}
      </span>
      <span className="h-4 w-px bg-border" aria-hidden="true" />
      <Clock className="hidden size-4 text-primary min-[400px]:block" aria-hidden="true" />
      <time
        className="font-mono font-semibold tabular-nums tracking-wider"
        dateTime={now?.toISOString()}
        suppressHydrationWarning
      >
        {now
          ? format.dateTime(now, { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })
          : "--:--:--"}
      </time>
    </div>
  );
}
