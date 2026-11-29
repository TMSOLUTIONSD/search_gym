"use client";

import { Building2, MapPin, Search, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useMemo, useRef, useState } from "react";
import { useRouter } from "@/i18n/navigation";
import type { GymListItem } from "@/lib/data/gyms";
import { cn } from "@/lib/utils";

export const normalise = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

type Option =
  | { type: "gym"; id: string; label: string; sub: string; slug: string }
  | { type: "place"; id: string; label: string; sub: string; value: string };

/**
 * Accessible combobox (WAI-ARIA 1.2): suggests gyms (go to the gym) and
 * districts/cities (filter the list). Free text also filters on Enter.
 */
export function SearchBox({
  allGyms,
  value,
  onChange,
}: {
  allGyms: GymListItem[];
  value: string;
  onChange: (q: string) => void;
}) {
  const t = useTranslations("Search");
  const router = useRouter();
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(value);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const options = useMemo<Option[]>(() => {
    const q = normalise(text.trim());
    if (!q) return [];
    const gyms: Option[] = allGyms
      .filter((g) => normalise(`${g.name} ${g.district} ${g.city}`).includes(q))
      .slice(0, 5)
      .map((g) => ({ type: "gym", id: `g-${g.slug}`, label: g.name, sub: `${g.district} · ${g.city}`, slug: g.slug }));
    const places = new Map<string, Option>();
    for (const g of allGyms) {
      for (const [place, kind] of [[g.district, t("kindDistrict")], [g.city, t("kindCity")]] as const) {
        if (normalise(place).includes(q) && !places.has(place)) {
          places.set(place, { type: "place", id: `p-${place}`, label: place, sub: kind, value: place });
        }
      }
    }
    return [...gyms, ...[...places.values()].slice(0, 4)];
  }, [allGyms, text, t]);

  const choose = (o: Option) => {
    setOpen(false);
    setActive(-1);
    if (o.type === "gym") {
      router.push(`/gym/${o.slug}`);
    } else {
      setText(o.value);
      onChange(o.value);
    }
  };

  const expanded = open && options.length > 0;

  return (
    <div className="relative">
      <label htmlFor={`${listId}-input`} className="sr-only">
        {t("label")}
      </label>
      <Search className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <input
        ref={inputRef}
        id={`${listId}-input`}
        type="search"
        role="combobox"
        autoComplete="off"
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={listId}
        aria-activedescendant={expanded && active >= 0 ? options[active]?.id : undefined}
        placeholder={t("placeholder")}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
          setActive(-1);
          if (e.target.value === "") onChange("");
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
            setActive((a) => Math.min(options.length - 1, a + 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(-1, a - 1));
          } else if (e.key === "Enter") {
            e.preventDefault();
            if (expanded && active >= 0) choose(options[active]);
            else {
              setOpen(false);
              onChange(text.trim());
            }
          } else if (e.key === "Escape") {
            setOpen(false);
            setActive(-1);
          }
        }}
        className="h-12 w-full rounded-xl border bg-card pr-11 pl-11 text-base shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-search-cancel-button]:hidden"
      />
      {text && (
        <button
          type="button"
          aria-label={t("clear")}
          onClick={() => {
            setText("");
            onChange("");
            inputRef.current?.focus();
          }}
          className="absolute top-1/2 right-2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      )}
      <ul
        id={listId}
        role="listbox"
        aria-label={t("label")}
        hidden={!expanded}
        className="absolute inset-x-0 top-full z-40 mt-1 max-h-80 overflow-y-auto rounded-xl border bg-popover p-1 shadow-lg"
      >
        {options.map((o, i) => (
          <li
            key={o.id}
            id={o.id}
            role="option"
            aria-selected={i === active}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => choose(o)}
            className={cn(
              "flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2",
              i === active ? "bg-muted" : "hover:bg-muted/60",
            )}
          >
            {o.type === "gym" ? (
              <Building2 className="size-4 shrink-0 text-primary" aria-hidden="true" />
            ) : (
              <MapPin className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            )}
            <span className="min-w-0">
              <span className="block truncate font-medium">{o.label}</span>
              <span className="block truncate text-xs text-muted-foreground">{o.sub}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="sr-only" aria-live="polite">
        {open && text ? t("suggestionsCount", { count: options.length }) : ""}
      </p>
    </div>
  );
}
