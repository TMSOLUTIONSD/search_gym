"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNow } from "@/hooks/use-now";
import type { GymListItem, GymView } from "@/lib/data/gyms";
import { GymSummaryCard } from "./gym-summary-card";
import { ZoneCard } from "./zone-card";

/** Grace after the expected slot before asking the server (heartbeat latency). */
const FIRST_RETRY_MS = 3_000;
/** Interval between retries while the next reading has not arrived yet. */
const RETRY_MS = 15_000;

/**
 * Live gym view. Refreshes when the countdown (derived from the last reading
 * ts, never from a client timer) reaches 0, when Supabase Realtime announces
 * a new reading in another tab/session, when the tab becomes visible, and on
 * "Refresh now". Refreshing only re-reads data — it never forces generation.
 */
export function GymLive({ initial, gyms }: { initial: GymView; gyms: GymListItem[] }) {
  const tz = useTranslations("Zones");
  const [gym, setGym] = useState(initial);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const now = useNow();
  const gymRef = useRef(gym);
  const inFlight = useRef(false);

  useEffect(() => {
    gymRef.current = gym;
  }, [gym]);

  const refresh = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setRefreshing(true);
    try {
      const res = await fetch(`/api/gyms/${encodeURIComponent(gymRef.current.slug)}/status`, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const next = (await res.json()) as GymView;
      const advanced = next.nextUpdateAt !== gymRef.current.nextUpdateAt;
      setGym(next);
      setAttempt((a) => (advanced ? 0 : a + 1));
      setRefreshError(false);
    } catch {
      setRefreshError(true);
      setAttempt((a) => a + 1);
    } finally {
      inFlight.current = false;
      setRefreshing(false);
    }
  }, []);

  // Countdown-driven refresh (with retries until the new reading lands).
  const nextMs = gym.nextUpdateAt ? Date.parse(gym.nextUpdateAt) : null;
  useEffect(() => {
    if (nextMs === null) return;
    const delay = Math.max(0, nextMs - Date.now()) + (attempt === 0 ? FIRST_RETRY_MS : RETRY_MS);
    const id = window.setTimeout(refresh, delay);
    return () => window.clearTimeout(id);
  }, [nextMs, attempt, refresh]);

  // Realtime: a new reading for one of our zones (from any tab or source).
  // supabase-js is loaded lazily, after the page is interactive.
  const zoneIds = gym.zones.map((z) => z.id).join(",");
  useEffect(() => {
    if (!zoneIds) return;
    let cancelled = false;
    let cleanup: (() => void) | undefined;
    let debounce: number | undefined;
    const start = window.setTimeout(async () => {
      const { getBrowserSupabase } = await import("@/lib/supabase/browser");
      const supabase = getBrowserSupabase();
      if (!supabase || cancelled) return;
      const channel = supabase
        .channel(`gym-${initial.id}`)
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "zone_readings", filter: `zone_id=in.(${zoneIds})` },
          () => {
            window.clearTimeout(debounce);
            debounce = window.setTimeout(refresh, 1200);
          },
        )
        .subscribe();
      cleanup = () => void supabase.removeChannel(channel);
    }, 1500);
    return () => {
      cancelled = true;
      window.clearTimeout(start);
      window.clearTimeout(debounce);
      cleanup?.();
    };
  }, [initial.id, zoneIds, refresh]);

  // Coming back to a background tab: refresh if a reading is due.
  useEffect(() => {
    const onVisible = () => {
      const next = gymRef.current.nextUpdateAt;
      if (document.visibilityState === "visible" && (!next || Date.parse(next) <= Date.now())) void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);

  const remainingMs = now === null || nextMs === null ? null : Math.max(0, nextMs - now);

  return (
    <div className="flex flex-col gap-8">
      <GymSummaryCard
        gym={gym}
        gyms={gyms}
        now={now}
        remainingMs={remainingMs}
        refreshing={refreshing}
        refreshError={refreshError}
        onRefresh={refresh}
      />

      <section aria-labelledby="zones-title">
        <div className="px-1">
          <h2 id="zones-title" className="font-heading text-[1.375rem] font-bold tracking-tight">
            {tz("title")}
          </h2>
          <p className="mt-0.5 text-[0.9375rem] text-muted-foreground">{tz("subtitle")}</p>
        </div>
        {gym.zones.length === 0 ? (
          <p className="metal-card mt-3 rounded-[1.375rem] p-5 text-muted-foreground">{tz("empty")}</p>
        ) : (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {gym.zones.map((zone, i) => (
              <ZoneCard key={zone.id} zone={zone} index={i} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
