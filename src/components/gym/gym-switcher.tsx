"use client";

import dynamic from "next/dynamic";
import { ArrowLeftRight, ChevronRight } from "lucide-react";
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
        className="flex h-[3.25rem] w-full items-center gap-3 px-4 text-left text-[1.0625rem] transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
      >
        <span className="btn-gloss flex size-[30px] shrink-0 items-center justify-center rounded-lg">
          <ArrowLeftRight className="size-4" aria-hidden="true" />
        </span>
        <span className="flex-1">{t("changeGym", { count: gyms.length })}</span>
        <ChevronRight className="size-5 text-[#c7c7cc]" aria-hidden="true" />
      </button>
      {loaded && <GymSwitcherDialog gyms={gyms} currentSlug={currentSlug} open={open} setOpen={setOpen} />}
    </>
  );
}
