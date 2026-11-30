"use client";

import { useFormatter } from "next-intl";
import { useSyncExternalStore } from "react";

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
    <div className="flex h-8 min-w-0 items-center gap-2 rounded-full bg-secondary px-3 text-[0.8125rem] font-semibold">
      <span className="relative flex size-2" aria-hidden="true">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-level-green opacity-60" />
        <span className="relative inline-flex size-2 rounded-full bg-level-green" />
      </span>
      <span className="sr-only">{liveLabel}</span>
      <span className="hidden whitespace-nowrap text-muted-foreground capitalize min-[420px]:inline">
        {now ? format.dateTime(now, { weekday: "short", day: "numeric" }) : "—"}
      </span>
      <time className="tabular-nums" dateTime={now?.toISOString()} suppressHydrationWarning>
        {now ? format.dateTime(now, { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }) : "--:--:--"}
      </time>
    </div>
  );
}
