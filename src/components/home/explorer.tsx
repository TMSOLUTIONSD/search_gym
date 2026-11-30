"use client";

import dynamic from "next/dynamic";
import { LocateFixed, Loader2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import type { GymListItem } from "@/lib/data/gyms";
import { useFavorites } from "@/lib/favorites";
import { SLOT_MS } from "@/lib/time";
import { cn } from "@/lib/utils";
import { GymList } from "./gym-list";
import { SearchBox } from "./search-box";
import { useDistance } from "./use-distance";

function MapLoading() {
  const t = useTranslations("Map");
  return (
    <div className="relative h-full">
      <Skeleton className="h-full w-full rounded-2xl" />
      <span className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">{t("loading")}</span>
    </div>
  );
}

// MapLibre is heavy and browser-only: load it after the page is interactive.
const GymMap = dynamic(() => import("./gym-map"), { ssr: false, loading: MapLoading });

const RADII_KM = [1, 3, 5, 10, 25];

type Geo = { status: "idle" } | { status: "locating" } | { status: "error"; reason: "denied" | "unsupported" } | {
  status: "ready";
  lat: number;
  lng: number;
};

export function Explorer({ initialGyms }: { initialGyms: GymListItem[] }) {
  const t = useTranslations("Near");
  const tl = useTranslations("List");
  const distance = useDistance();
  const { favorites } = useFavorites();
  const [query, setQuery] = useState("");
  const [geo, setGeo] = useState<Geo>({ status: "idle" });
  const [radiusKm, setRadiusKm] = useState(5);
  const [gyms, setGyms] = useState(initialGyms);
  const [allGyms, setAllGyms] = useState(initialGyms);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const requestId = useRef(0);

  const near = useMemo(() => (geo.status === "ready" ? { lat: geo.lat, lng: geo.lng } : null), [geo]);
  const filtersActive = query !== "" || near !== null;

  const load = useCallback(async () => {
    const id = ++requestId.current;
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (near) {
      params.set("lat", String(near.lat));
      params.set("lng", String(near.lng));
      params.set("radius_m", String(radiusKm * 1000));
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/gyms?${params}`, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as GymListItem[];
      if (id !== requestId.current) return; // a newer request superseded this one
      setGyms(data);
      if (!params.size) setAllGyms(data);
      setError(false);
    } catch {
      if (id === requestId.current) setError(true);
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [query, near, radiusKm]);

  // Reload when filters change (the first render uses the server data).
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const id = window.setTimeout(load, 200);
    return () => window.clearTimeout(id);
  }, [load]);

  // Keep marker colours fresh: reload shortly after every 5-minute slot.
  useEffect(() => {
    const delay = SLOT_MS - (Date.now() % SLOT_MS) + 8_000;
    const id = window.setTimeout(load, delay);
    return () => window.clearTimeout(id);
  }, [load, gyms]);

  const locate = () => {
    if (!("geolocation" in navigator)) {
      setGeo({ status: "error", reason: "unsupported" });
      return;
    }
    setGeo({ status: "locating" });
    navigator.geolocation.getCurrentPosition(
      (pos) => setGeo({ status: "ready", lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => setGeo({ status: "error", reason: "denied" }),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 },
    );
  };

  // Favourites first unless sorting by distance.
  const sorted = useMemo(() => {
    if (near) return gyms;
    return [...gyms].sort((a, b) => Number(favorites.includes(b.slug)) - Number(favorites.includes(a.slug)));
  }, [gyms, favorites, near]);

  return (
    <div className="flex flex-col gap-4">
      <SearchBox allGyms={allGyms} value={query} onChange={setQuery} />

      <div className="flex flex-wrap items-center gap-2">
        {geo.status === "ready" ? (
          <>
            <span className="btn-gloss inline-flex h-9 items-center gap-2 rounded-full px-3.5 text-[0.9375rem] font-semibold">
              <LocateFixed className="size-4" aria-hidden="true" />
              {t("active", { radius: distance(radiusKm * 1000) })}
              <button
                type="button"
                onClick={() => setGeo({ status: "idle" })}
                aria-label={t("clear")}
                className="-mr-1 rounded-full p-0.5 hover:bg-white/20"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </span>
            <label className="inline-flex items-center gap-2 text-sm text-muted-foreground">
              {t("radius")}
              <select
                value={radiusKm}
                onChange={(e) => setRadiusKm(Number(e.target.value))}
                className="h-9 rounded-full border-0 bg-card px-3 text-[0.9375rem] font-semibold text-foreground shadow-[0_1px_2px_rgb(0_0_0/0.08)]"
              >
                {RADII_KM.map((r) => (
                  <option key={r} value={r}>
                    {distance(r * 1000)}
                  </option>
                ))}
              </select>
            </label>
          </>
        ) : (
          <button
            type="button"
            onClick={locate}
            disabled={geo.status === "locating"}
            className="btn-gloss inline-flex h-9 items-center gap-2 rounded-full px-4 text-[0.9375rem] font-semibold transition-[filter] hover:brightness-110 disabled:opacity-60"
          >
            {geo.status === "locating" ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <LocateFixed className="size-4" aria-hidden="true" />
            )}
            {geo.status === "locating" ? t("locating") : t("button")}
          </button>
        )}
      </div>
      {geo.status === "error" && (
        <p role="alert" className="text-sm text-level-red-ink">
          {geo.reason === "denied" ? t("denied") : t("unsupported")}
        </p>
      )}

      <div className="metal-card h-[42vh] min-h-64 max-h-[480px] overflow-hidden rounded-[1.375rem]">
        <GymMap gyms={gyms} userLocation={near} />
      </div>

      <section aria-labelledby="list-title" aria-busy={loading}>
        <div className="mb-2 flex items-baseline justify-between gap-2 px-1">
          <h2 id="list-title" className="font-heading text-[1.375rem] font-bold tracking-tight">
            {tl("title")}
          </h2>
          <span className={cn("text-[0.9375rem] text-muted-foreground", loading && "opacity-60")} aria-live="polite">
            {tl("count", { count: gyms.length })}
          </span>
        </div>
        {error && <p role="alert" className="mb-2 text-sm text-level-red-ink">{tl("error")}</p>}
        <GymList gyms={sorted} emptyText={near ? tl("emptyNear") : filtersActive ? tl("empty") : tl("empty")} />
      </section>
    </div>
  );
}
