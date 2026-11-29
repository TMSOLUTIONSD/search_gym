"use client";

import { Search, Heart } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import { LEVEL_STYLES, LevelIcon, usePercent } from "@/components/level";
import { useFavorites } from "@/lib/favorites";
import { LinkPending } from "@/components/link-pending";
import type { GymListItem } from "@/lib/data/gyms";
import { cn } from "@/lib/utils";

const normalise = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export function GymSwitcher({ gyms, currentSlug }: { gyms: GymListItem[]; currentSlug: string }) {
  const t = useTranslations("Gym");
  const tc = useTranslations("Common");
  const tl = useTranslations("Level");
  const pct = usePercent();
  const { favorites } = useFavorites();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = normalise(query.trim());
    const list = q ? gyms.filter((g) => normalise(`${g.name} ${g.district} ${g.city}`).includes(q)) : gyms;
    const fav = list.filter((g) => favorites.includes(g.slug));
    const rest = list.filter((g) => !favorites.includes(g.slug));
    return { fav, rest };
  }, [gyms, query, favorites]);

  const renderItem = (g: GymListItem) => (
    <li key={g.slug}>
      <Link
        href={`/gym/${g.slug}`}
        prefetch={false}
        onClick={() => setOpen(false)}
        aria-current={g.slug === currentSlug ? "page" : undefined}
        className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none aria-[current=page]:bg-muted"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{g.name}</span>
          <span className="block truncate text-xs text-muted-foreground">{g.district} · {g.city}</span>
        </span>
        <span className={cn("inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-xs", LEVEL_STYLES[g.level].soft)}>
          <LevelIcon level={g.level} className="size-3.5" />
          <span className="sr-only">{tl(g.level)}</span>
          {g.pct === null ? "—" : pct(g.pct)}
        </span>
        <LinkPending />
      </Link>
    </li>
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        className="flex h-11 w-full items-center gap-2 rounded-xl border bg-muted/60 px-3 text-left font-medium transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <Search className="size-4 text-muted-foreground" aria-hidden="true" />
        {t("changeGym", { count: gyms.length })}
      </DialogTrigger>
      <DialogContent closeLabel={tc("close")} className="max-h-[85dvh] grid-rows-[auto_auto_1fr] sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("chooseGym")}</DialogTitle>
        </DialogHeader>
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("filterPlaceholder")}
          aria-label={t("filterPlaceholder")}
        />
        <div className="-mx-2 overflow-y-auto">
          {filtered.fav.length > 0 && (
            <section aria-label={t("favorites")} className="mb-2">
              <h3 className="flex items-center gap-1 px-2 py-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                <Heart className="size-3" aria-hidden="true" /> {t("favorites")}
              </h3>
              <ul>{filtered.fav.map(renderItem)}</ul>
            </section>
          )}
          <section aria-label={t("allGyms")}>
            {filtered.fav.length > 0 && (
              <h3 className="px-2 py-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{t("allGyms")}</h3>
            )}
            <ul>{filtered.rest.map(renderItem)}</ul>
          </section>
          {filtered.fav.length + filtered.rest.length === 0 && (
            <p className="px-2 py-4 text-sm text-muted-foreground">{t("noMatches")}</p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
