"use client";

import dynamic from "next/dynamic";
import { useFormatter, useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { saveGym, type GymFormState } from "@/lib/admin/actions";
import type { AdminGym } from "@/lib/admin/data";
import { cn } from "@/lib/utils";

const LocationPicker = dynamic(() => import("./location-picker"), {
  ssr: false,
  loading: () => <Skeleton className="h-72 w-full rounded-xl" />,
});

const DEFAULT_HOURS: AdminGym["opening_hours"] = {
  "1": ["06:00", "23:00"], "2": ["06:00", "23:00"], "3": ["06:00", "23:00"], "4": ["06:00", "23:00"],
  "5": ["06:00", "22:30"], "6": ["09:00", "21:00"], "7": ["09:00", "15:00"],
};
const DAYS = ["1", "2", "3", "4", "5", "6", "7"] as const;

function Field({ id, label, error, help, children }: { id: string; label: string; error?: string; help?: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {help && !error && <p className="text-xs text-muted-foreground">{help}</p>}
      {error && <p id={`${id}-error`} className="text-xs text-level-red-ink">{error}</p>}
    </div>
  );
}

export function GymForm({ gym }: { gym?: AdminGym }) {
  const t = useTranslations("Admin");
  const format = useFormatter();
  const [state, action, pending] = useActionState<GymFormState, FormData>(saveGym, null);
  const [lat, setLat] = useState(gym?.lat ?? 37.6055);
  const [lng, setLng] = useState(gym?.lng ?? -0.986);
  const hours = gym?.opening_hours ?? DEFAULT_HOURS;
  const [closed, setClosed] = useState<Record<string, boolean>>(Object.fromEntries(DAYS.map((d) => [d, !hours[d]])));
  const err = (f: string) => {
    const code = state?.errors?.[f];
    if (!code) return undefined;
    if (code === "slugTaken") return t("gymForm.slugTaken");
    if (code === "timezoneInvalid") return t("gymForm.timezoneInvalid");
    if (code === "hoursInvalid") return t("gymForm.hoursInvalid");
    return t("errorValidation");
  };
  const dayName = (d: string) => format.dateTime(new Date(Date.UTC(2024, 0, Number(d), 12)), { weekday: "long", timeZone: "UTC" });

  return (
    <form action={action} className="grid gap-6 rounded-2xl border bg-card p-5" noValidate>
      {gym && <input type="hidden" name="id" value={gym.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="name" label={t("gymForm.name")} error={err("name")}>
          <Input id="name" name="name" defaultValue={gym?.name} required aria-invalid={!!err("name")} />
        </Field>
        <Field id="slug" label={t("gymForm.slug")} help={t("gymForm.slugHelp")} error={err("slug")}>
          <Input id="slug" name="slug" defaultValue={gym?.slug} required pattern="[a-z0-9]+(-[a-z0-9]+)*" aria-invalid={!!err("slug")} />
        </Field>
        <Field id="address" label={t("gymForm.address")} error={err("address")}>
          <Input id="address" name="address" defaultValue={gym?.address} required aria-invalid={!!err("address")} />
        </Field>
        <Field id="district" label={t("gymForm.district")} error={err("district")}>
          <Input id="district" name="district" defaultValue={gym?.district} required aria-invalid={!!err("district")} />
        </Field>
        <Field id="city" label={t("gymForm.city")} error={err("city")}>
          <Input id="city" name="city" defaultValue={gym?.city} required aria-invalid={!!err("city")} />
        </Field>
        <Field id="timezone" label={t("gymForm.timezone")} error={err("timezone")}>
          <Input id="timezone" name="timezone" defaultValue={gym?.timezone ?? "Europe/Madrid"} required aria-invalid={!!err("timezone")} />
        </Field>
      </div>

      <label className="flex items-center gap-2 text-sm font-medium">
        <input type="checkbox" name="is_active" defaultChecked={gym?.is_active ?? true} className="size-4 accent-[var(--primary)]" />
        {t("gymForm.isActive")}
      </label>

      <fieldset className="grid gap-3">
        <legend className="mb-1 font-semibold">{t("gymForm.location")}</legend>
        <p className="text-sm text-muted-foreground">{t("gymForm.locationHelp")}</p>
        {process.env.NEXT_PUBLIC_MAPTILER_KEY ? (
          <LocationPicker lat={lat} lng={lng} label={t("gymForm.location")} onChange={(a, b) => { setLat(Number(a.toFixed(6))); setLng(Number(b.toFixed(6))); }} />
        ) : (
          <p className="text-sm text-muted-foreground">{t("gymForm.mapUnavailable")}</p>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field id="lat" label={t("gymForm.lat")} error={err("lat")}>
            <Input id="lat" name="lat" type="number" step="0.000001" value={lat} onChange={(e) => setLat(Number(e.target.value))} />
          </Field>
          <Field id="lng" label={t("gymForm.lng")} error={err("lng")}>
            <Input id="lng" name="lng" type="number" step="0.000001" value={lng} onChange={(e) => setLng(Number(e.target.value))} />
          </Field>
        </div>
      </fieldset>

      <fieldset className="grid gap-2">
        <legend className="mb-1 font-semibold">{t("gymForm.hours")}</legend>
        {DAYS.map((d) => (
          <div key={d} className="grid grid-cols-[minmax(6.5rem,1fr)_auto] items-center gap-x-3 gap-y-1 sm:grid-cols-[10rem_auto_1fr_1fr]">
            <span className="text-sm font-medium capitalize">{dayName(d)}</span>
            <label className="flex items-center gap-1.5 text-sm">
              <input type="checkbox" name={`closed_${d}`} checked={closed[d]} onChange={(e) => setClosed({ ...closed, [d]: e.target.checked })} className="size-4" />
              {t("gymForm.closed")}
            </label>
            <label className={cn("flex items-center gap-2 text-sm", closed[d] && "opacity-40")}>
              <span className="w-14 text-muted-foreground">{t("gymForm.opens")}</span>
              <Input type="time" name={`open_${d}`} defaultValue={hours[d]?.[0] ?? "07:00"} disabled={closed[d]} className="h-9" />
            </label>
            <label className={cn("flex items-center gap-2 text-sm", closed[d] && "opacity-40")}>
              <span className="w-14 text-muted-foreground">{t("gymForm.closes")}</span>
              <Input type="time" name={`close_${d}`} defaultValue={hours[d]?.[1] ?? "22:00"} disabled={closed[d]} className="h-9" />
            </label>
            {err(`hours_${d}`) && <p className="col-span-full text-xs text-level-red-ink">{err(`hours_${d}`)}</p>}
          </div>
        ))}
      </fieldset>

      <div className="flex flex-wrap items-center gap-3" aria-live="polite">
        <Button type="submit" disabled={pending} className="h-10 px-5">
          {pending ? t("saving") : gym ? t("save") : t("gymForm.create")}
        </Button>
        {state?.ok && <span className="text-sm text-level-green-ink">{t("saved")}</span>}
        {state?.errors?.form && <span role="alert" className="text-sm text-level-red-ink">{t("errorGeneric")}</span>}
        {state?.errors && !state.errors.form && Object.keys(state.errors).length > 0 && (
          <span role="alert" className="text-sm text-level-red-ink">{t("errorValidation")}</span>
        )}
      </div>
    </form>
  );
}
