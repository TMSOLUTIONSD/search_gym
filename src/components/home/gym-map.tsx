"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import * as maplibregl from "maplibre-gl";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { getPathname } from "@/i18n/navigation";
import pkg from "maplibre-gl/package.json";

// Served from /public (copied at build time by scripts/copy-maplibre-worker.mjs).
maplibregl.setWorkerUrl(`/maplibre/maplibre-gl-worker-${pkg.version}.mjs`);
import type { GymListItem } from "@/lib/data/gyms";
import type { DisplayLevel } from "@/lib/levels";

const DEFAULT_CENTER: [number, number] = [-0.986, 37.605]; // Cartagena

/** Marker colours (CSS variables from globals.css). Shape/text also differ by level. */
const MARKER: Record<DisplayLevel, { bg: string; fg: string; glyph: string }> = {
  green: { bg: "var(--level-green)", fg: "#0b3d1d", glyph: "✓" },
  yellow: { bg: "var(--level-yellow)", fg: "#3d2e00", glyph: "!" },
  red: { bg: "#d70015", fg: "#fff", glyph: "!!" },
  stale: { bg: "var(--level-gray)", fg: "#fff", glyph: "?" },
};

export interface GymMapProps {
  gyms: GymListItem[];
  userLocation: { lat: number; lng: number } | null;
}

export default function GymMap({ gyms, userLocation }: GymMapProps) {
  const t = useTranslations("Map");
  const tl = useTranslations("Level");
  const tn = useTranslations("Near");
  const locale = useLocale();
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markers = useRef<maplibregl.Marker[]>([]);
  const [failed, setFailed] = useState(false);
  const key = process.env.NEXT_PUBLIC_MAPTILER_KEY;

  // Create the map once.
  useEffect(() => {
    if (!container.current || !key) return;
    const map = new maplibregl.Map({
      container: container.current,
      style: `https://api.maptiler.com/maps/streets-v2/style.json?key=${key}`,
      center: DEFAULT_CENTER,
      zoom: 11,
      attributionControl: { compact: true },
      cooperativeGestures: true,
      locale: {
        "NavigationControl.ZoomIn": t("zoomIn"),
        "NavigationControl.ZoomOut": t("zoomOut"),
        "NavigationControl.ResetBearing": t("resetBearing"),
        "AttributionControl.ToggleAttribution": t("toggleAttribution"),
        "AttributionControl.MapFeedback": t("mapFeedback"),
        "CooperativeGesturesHandler.WindowsHelpText": t("gestureWindows"),
        "CooperativeGesturesHandler.MacHelpText": t("gestureMac"),
        "CooperativeGesturesHandler.MobileHelpText": t("gestureMobile"),
        "Popup.Close": t("popupClose"),
        "Marker.Title": t("markerTitle"),
      },
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    map.on("error", (e) => {
      // Style/tiles failing to load (bad key, offline) → show the fallback.
      if (!map.isStyleLoaded() && String((e as { error?: { message?: string } }).error?.message ?? "").match(/style|Failed to fetch|401|403/i)) {
        setFailed(true);
      }
    });
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
    // Re-created on locale change so MapLibre's own strings follow the language.
  }, [key, t]);

  // (Re)draw markers when the data changes.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    markers.current.forEach((m) => m.remove());
    markers.current = [];

    for (const g of gyms) {
      const style = MARKER[g.level];
      const label = t("marker", { name: g.name, level: tl(g.level) });
      const el = document.createElement("button");
      el.type = "button";
      el.setAttribute("aria-label", label);
      el.title = label;
      // Apple-Maps-like callout: white pill with level dot (colour + glyph) and the %.
      el.className =
        "flex items-center gap-1.5 rounded-xl bg-white py-1 pr-2.5 pl-1 text-[13px] font-bold text-[#1d1d1f] shadow-[0_4px_14px_rgba(0,0,0,0.18)] ring-1 ring-black/5 transition-transform hover:scale-105 focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none";
      const dot = document.createElement("span");
      dot.setAttribute("aria-hidden", "true");
      dot.className = "flex size-5 items-center justify-center rounded-full text-[10px] leading-none font-extrabold";
      dot.style.background = style.bg;
      dot.style.color = style.fg;
      dot.textContent = style.glyph;
      const value = document.createElement("span");
      value.setAttribute("aria-hidden", "true");
      value.className = "tabular-nums";
      value.textContent = g.pct === null ? "—" : `${Math.round(g.pct)}%`;
      el.append(dot, value);

      const popup = document.createElement("div");
      popup.className = "min-w-40 p-1 font-sans";
      const title = document.createElement("p");
      title.className = "font-semibold text-sm";
      title.textContent = g.name;
      const sub = document.createElement("p");
      sub.className = "text-xs text-neutral-600";
      sub.textContent = `${g.district} · ${tl(g.level)}`;
      const link = document.createElement("a");
      link.className = "mt-2 inline-block text-sm font-medium text-[var(--primary)] underline underline-offset-4";
      link.href = getPathname({ href: `/gym/${g.slug}`, locale });
      link.textContent = t("openGym");
      popup.append(title, sub, link);

      markers.current.push(
        new maplibregl.Marker({ element: el })
          .setLngLat([g.lng, g.lat])
          .setPopup(new maplibregl.Popup({ offset: 22, closeButton: false }).setDOMContent(popup))
          .addTo(map),
      );
    }

    if (userLocation) {
      const me = document.createElement("div");
      me.className = "size-4 rounded-full border-2 border-white bg-blue-600 shadow-[0_0_0_6px_rgba(37,99,235,0.25)]";
      me.setAttribute("role", "img");
      me.setAttribute("aria-label", tn("you"));
      markers.current.push(new maplibregl.Marker({ element: me }).setLngLat([userLocation.lng, userLocation.lat]).addTo(map));
    }

    const points: [number, number][] = gyms.map((g) => [g.lng, g.lat]);
    if (userLocation) points.push([userLocation.lng, userLocation.lat]);
    if (points.length === 1) {
      map.easeTo({ center: points[0], zoom: 14 });
    } else if (points.length > 1) {
      const bounds = points.reduce((b, p) => b.extend(p), new maplibregl.LngLatBounds(points[0], points[0]));
      map.fitBounds(bounds, { padding: 48, maxZoom: 15, duration: 600 });
    }
  }, [gyms, userLocation, locale, t, tl, tn]);

  if (!key || failed) {
    return (
      <div className="flex h-full items-center justify-center rounded-[1.25rem] bg-muted/50 p-6 text-center text-sm text-muted-foreground">
        {t("unavailable")}
      </div>
    );
  }

  return <div ref={container} role="region" aria-label={t("label")} className="h-full w-full overflow-hidden rounded-[1.25rem]" />;
}
