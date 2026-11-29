"use client";

import { Heart } from "lucide-react";
import { useTranslations } from "next-intl";
import { useFavorites } from "@/lib/favorites";
import { cn } from "@/lib/utils";

export function FavoriteButton({ slug, name, className }: { slug: string; name: string; className?: string }) {
  const t = useTranslations("Gym");
  const { isFavorite, toggle } = useFavorites();
  const active = isFavorite(slug);
  return (
    <button
      type="button"
      onClick={() => toggle(slug)}
      aria-pressed={active}
      aria-label={active ? t("favoriteRemove", { name }) : t("favoriteAdd", { name })}
      className={cn(
        "inline-flex size-10 shrink-0 items-center justify-center rounded-full border bg-card transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
        active && "border-level-red/40 bg-level-red-soft",
        className,
      )}
    >
      <Heart className={cn("size-5", active ? "fill-level-red text-level-red" : "text-muted-foreground")} aria-hidden="true" />
    </button>
  );
}
