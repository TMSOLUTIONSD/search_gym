"use client";

import { useCallback, useSyncExternalStore } from "react";

const KEY = "search-gym:favorites";
const EVENT = "search-gym:favorites-changed";

function read(): string[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function write(slugs: string[]) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(slugs));
  } catch {
    // Storage full or disabled (private mode): favourites just won't persist.
  }
  window.dispatchEvent(new Event(EVENT));
}

let cache: { raw: string; value: string[] } | null = null;
function snapshot(): string[] {
  let raw = "[]";
  try {
    raw = window.localStorage.getItem(KEY) ?? "[]";
  } catch {
    // ignore
  }
  if (!cache || cache.raw !== raw) cache = { raw, value: read() };
  return cache.value;
}

function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(EVENT, cb);
  };
}

const EMPTY: string[] = [];

/** Favourite gym slugs stored in localStorage (no account needed). */
export function useFavorites() {
  const favorites = useSyncExternalStore(subscribe, snapshot, () => EMPTY);
  const toggle = useCallback((slug: string) => {
    const current = read();
    write(current.includes(slug) ? current.filter((s) => s !== slug) : [...current, slug]);
  }, []);
  return { favorites, isFavorite: (slug: string) => favorites.includes(slug), toggle };
}
