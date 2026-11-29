"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import * as maplibregl from "maplibre-gl";
import pkg from "maplibre-gl/package.json";
import { useEffect, useRef } from "react";

maplibregl.setWorkerUrl(`/maplibre/maplibre-gl-worker-${pkg.version}.mjs`);

/** Click-to-place map. Calls onChange with the clicked coordinates. */
export default function LocationPicker({
  lat,
  lng,
  onChange,
  label,
}: {
  lat: number;
  lng: number;
  onChange: (lat: number, lng: number) => void;
  label: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const onChangeRef = useRef(onChange);
  const key = process.env.NEXT_PUBLIC_MAPTILER_KEY;

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (!ref.current || !key) return;
    const map = new maplibregl.Map({
      container: ref.current,
      style: `https://api.maptiler.com/maps/streets-v2/style.json?key=${key}`,
      center: [lng, lat],
      zoom: 14,
      attributionControl: { compact: true },
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }));
    markerRef.current = new maplibregl.Marker({ color: "#15803d", draggable: true }).setLngLat([lng, lat]).addTo(map);
    markerRef.current.on("dragend", () => {
      const p = markerRef.current!.getLngLat();
      onChangeRef.current(p.lat, p.lng);
    });
    map.on("click", (e) => {
      markerRef.current!.setLngLat(e.lngLat);
      onChangeRef.current(e.lngLat.lat, e.lngLat.lng);
    });
    mapRef.current = map;
    return () => map.remove();
    // Created once; position updates are handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    if (Number.isFinite(lat) && Number.isFinite(lng)) markerRef.current?.setLngLat([lng, lat]);
  }, [lat, lng]);

  return <div ref={ref} role="region" aria-label={label} className="h-72 w-full overflow-hidden rounded-xl border" />;
}
