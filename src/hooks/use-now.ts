"use client";

import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
let timer: number | null = null;
let current = 0;

function subscribe(cb: () => void) {
  listeners.add(cb);
  if (timer === null) {
    current = Date.now();
    timer = window.setInterval(() => {
      current = Date.now();
      listeners.forEach((l) => l());
    }, 1000);
  }
  return () => {
    listeners.delete(cb);
    if (listeners.size === 0 && timer !== null) {
      window.clearInterval(timer);
      timer = null;
    }
  };
}

const getSnapshot = () => (timer === null ? Date.now() : current);
const getServerSnapshot = () => null;

/** Current time (ms), ticking every second. `null` during SSR/hydration. */
export function useNow(): number | null {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
