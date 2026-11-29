"use client";

import { Copy, KeyRound } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createDataSource, setDataSourceActive } from "@/lib/admin/actions";
import type { AdminSource } from "@/lib/admin/data";
import { cn } from "@/lib/utils";

const NEW_TYPES = ["camera_agent", "turnstile", "sensor"] as const;

export function SourcesPanel({ gymId, sources }: { gymId: string; sources: AdminSource[] }) {
  const t = useTranslations("Admin");
  const format = useFormatter();
  const [type, setType] = useState<(typeof NEW_TYPES)[number]>("camera_agent");
  const [name, setName] = useState("");
  const [created, setCreated] = useState<{ id: string; apiKey: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(false);
  const [pending, start] = useTransition();
  const typeLabel = (ty: string) => (t.has(`sources.types.${ty}` as never) ? t(`sources.types.${ty}` as never) : ty);

  return (
    <section aria-labelledby="sources-title" className="grid gap-3">
      <h2 id="sources-title" className="text-xl font-bold">{t("sources.title")}</h2>
      <ul className="grid gap-2">
        {sources.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-3 text-sm">
            <KeyRound className="size-4 text-muted-foreground" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="font-medium">
                {s.name || typeLabel(s.type)} <span className="text-muted-foreground">· {typeLabel(s.type)}</span>
              </p>
              <p className="font-mono text-xs break-all text-muted-foreground">
                {t("sources.sourceId")}: {s.id} · {s.api_key_prefix ? t("sources.keyPrefix", { prefix: s.api_key_prefix }) : t("sources.noKey")}
              </p>
              <p className="text-xs text-muted-foreground">
                {s.last_seen_at ? t("sources.lastSeen", { time: format.dateTime(new Date(s.last_seen_at), { dateStyle: "short", timeStyle: "short" }) }) : t("sources.never")}
              </p>
            </div>
            <span className={cn("rounded-full border px-2 py-0.5 text-xs", s.is_active ? "bg-level-green-soft text-level-green-ink" : "bg-level-gray-soft text-level-gray-ink")}>
              {s.is_active ? t("gyms.active") : t("sources.disabled")}
            </span>
            <Button
              type="button"
              variant="outline"
              className="h-8"
              disabled={pending}
              onClick={() => start(async () => void (await setDataSourceActive(s.id, !s.is_active)))}
            >
              {s.is_active ? t("sources.disable") : t("sources.enable")}
            </Button>
          </li>
        ))}
      </ul>

      {created && (
        <div role="status" className="grid gap-2 rounded-xl border border-level-yellow/60 bg-level-yellow-soft p-4 text-sm text-level-yellow-ink">
          <p className="font-semibold">{t("sources.keyOnce")}</p>
          <p className="font-mono text-xs">{t("sources.sourceId")}: {created.id}</p>
          <div className="flex flex-wrap items-center gap-2">
            <code className="rounded bg-card px-2 py-1 font-mono text-xs break-all text-foreground">{created.apiKey}</code>
            <Button
              type="button"
              variant="outline"
              className="h-8"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(created.apiKey);
                  setCopied(true);
                } catch {
                  setCopied(false);
                }
              }}
            >
              <Copy className="size-4" aria-hidden="true" /> {copied ? t("sources.copied") : t("sources.copy")}
            </Button>
          </div>
        </div>
      )}

      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const res = await createDataSource(gymId, type, name);
            if (res.ok) {
              setCreated({ id: res.id, apiKey: res.apiKey });
              setCopied(false);
              setName("");
              setError(false);
            } else setError(true);
          });
        }}
      >
        <label className="grid gap-1.5 text-sm font-medium">
          {t("sources.type")}
          <select value={type} onChange={(e) => setType(e.target.value as typeof type)} className="h-9 rounded-lg border bg-card px-2">
            {NEW_TYPES.map((ty) => (
              <option key={ty} value={ty}>{typeLabel(ty)}</option>
            ))}
          </select>
        </label>
        <label className="grid flex-1 gap-1.5 text-sm font-medium">
          {t("sources.name")}
          <Input value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} />
        </label>
        <Button type="submit" disabled={pending || !name.trim()} className="h-9">
          {t("sources.create")}
        </Button>
        {error && <p role="alert" className="w-full text-sm text-level-red-ink">{t("errorGeneric")}</p>}
      </form>
    </section>
  );
}
