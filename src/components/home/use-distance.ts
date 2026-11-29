"use client";

import { useFormatter } from "next-intl";

/** "850 m", "2,4 km" in the current locale. */
export function useDistance() {
  const format = useFormatter();
  return (meters: number) =>
    meters < 1000
      ? format.number(Math.round(meters / 10) * 10, { style: "unit", unit: "meter" })
      : format.number(meters / 1000, { style: "unit", unit: "kilometer", maximumFractionDigits: 1 });
}
