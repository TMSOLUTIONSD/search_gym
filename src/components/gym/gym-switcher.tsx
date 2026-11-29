"use client";

import dynamic from "next/dynamic";
import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { GymListItem } from "@/lib/data/gyms";

const GymSwitcherDialog = dynamic(() => import("./gym-switcher-dialog"), { ssr: false });

export function GymSwitcher({ gyms, currentSlug }: { gyms: GymListItem[]; currentSlug: string }) {
  const t = useTranslations("Gym");
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          setLoaded(true);
          setOpen(true);
        }}
        // Warm the chunk on intent so the dialog opens instantly.
        onPointerEnter={() => void import("./gym-switcher-dialog")}
        onFocus={() => void import("./gym-switcher-dialog")}
        className="flex h-11 w-full items-center gap-2 rounded-xl border bg-muted/60 px-3 text-left font-medium transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <Search className="size-4 text-muted-foreground" aria-hidden="true" />
        {t("changeGym", { count: gyms.length })}
      </button>
      {loaded && <GymSwitcherDialog gyms={gyms} currentSlug={currentSlug} open={open} setOpen={setOpen} />}
    </>
  );
}
