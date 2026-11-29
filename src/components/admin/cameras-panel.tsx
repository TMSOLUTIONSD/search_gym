"use client";

import { Camera, ImageUp, PencilRuler, Trash2, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import { createCamera, deleteCamera, setCameraImage } from "@/lib/admin/actions";
import type { AdminCamera, AdminZone } from "@/lib/admin/data";
import { getBrowserSupabase } from "@/lib/supabase/browser";

function imageSize(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({ width: img.naturalWidth || 1280, height: img.naturalHeight || 720 });
      URL.revokeObjectURL(url);
    };
    img.onerror = reject;
    img.src = url;
  });
}

function CameraCard({ gymId, camera, zones }: { gymId: string; camera: AdminCamera; zones: AdminZone[] }) {
  const t = useTranslations("Admin");
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const count = zones.filter((z) => z.camera_id === camera.id).length;

  const upload = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      const supabase = getBrowserSupabase();
      if (!supabase) throw new Error("no client");
      const { width, height } = await imageSize(file);
      const ext = (file.name.split(".").pop() ?? "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
      const path = `${gymId}/${camera.id}-${Date.now()}.${ext}`;
      // Uploaded with the admin's own session: Storage RLS only allows admins.
      const { error: upErr } = await supabase.storage.from("camera-references").upload(path, file, { contentType: file.type });
      if (upErr) throw upErr;
      const res = await setCameraImage(camera.id, path, width, height);
      if (!res.ok) throw new Error(res.error);
    } catch {
      setError(t("cameras.uploadError"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="grid gap-3 rounded-2xl border bg-card p-4 sm:grid-cols-[220px_1fr]">
      <div className="relative aspect-video overflow-hidden rounded-lg border bg-muted">
        {camera.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from a private bucket
          <img src={camera.imageUrl} alt="" className="size-full object-cover" />
        ) : (
          <span className="flex size-full items-center justify-center gap-2 text-sm text-muted-foreground">
            <Camera className="size-4" aria-hidden="true" /> {t("cameras.noImage")}
          </span>
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <p className="font-semibold">{camera.name}</p>
        <p className="text-sm text-muted-foreground">
          {t("cameras.size", { width: camera.width, height: camera.height })} · {t("cameras.zones", { count })}
        </p>
        <div className="mt-auto flex flex-wrap gap-2">
          <Link
            href={`/admin/gyms/${gymId}/cameras/${camera.id}`}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground"
          >
            <PencilRuler className="size-4" aria-hidden="true" /> {t("cameras.drawZones")}
          </Link>
          <Button type="button" variant="outline" className="h-9" disabled={busy} onClick={() => input.current?.click()}>
            <ImageUp className="size-4" aria-hidden="true" />
            {busy ? t("cameras.uploading") : camera.imageUrl ? t("cameras.replace") : t("cameras.upload")}
          </Button>
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            aria-label={t("cameras.upload")}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void upload(f);
              e.target.value = "";
            }}
          />
          <Button
            type="button"
            variant="destructive"
            className="h-9"
            disabled={pending}
            onClick={() => {
              if (!window.confirm(t("cameras.confirmDelete", { name: camera.name }))) return;
              start(async () => {
                const res = await deleteCamera(camera.id);
                if (!res.ok) setError(res.error === "hasZones" ? t("cameras.deleteBlocked") : t("errorGeneric"));
              });
            }}
          >
            <Trash2 className="size-4" aria-hidden="true" /> {t("delete")}
          </Button>
        </div>
        {error && <p role="alert" className="text-sm text-level-red-ink">{error}</p>}
      </div>
    </li>
  );
}

export function CamerasPanel({ gymId, cameras, zones }: { gymId: string; cameras: AdminCamera[]; zones: AdminZone[] }) {
  const t = useTranslations("Admin");
  const [name, setName] = useState("");
  const [pending, start] = useTransition();
  const [error, setError] = useState(false);

  return (
    <section aria-labelledby="cameras-title" className="grid gap-3">
      <h2 id="cameras-title" className="text-xl font-bold">{t("cameras.title")}</h2>
      <p className="flex items-start gap-2 rounded-xl border border-level-yellow/60 bg-level-yellow-soft p-3 text-sm text-level-yellow-ink">
        <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>
          {t("cameras.noPeople")} {t("cameras.privateNote")}
        </span>
      </p>
      <ul className="grid gap-3">
        {cameras.map((c) => (
          <CameraCard key={c.id} gymId={gymId} camera={c} zones={zones} />
        ))}
      </ul>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const res = await createCamera(gymId, name);
            setError(!res.ok);
            if (res.ok) setName("");
          });
        }}
      >
        <label className="grid flex-1 gap-1.5 text-sm font-medium">
          {t("cameras.name")}
          <Input value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} />
        </label>
        <Button type="submit" disabled={pending || !name.trim()} className="h-9">
          {t("cameras.new")}
        </Button>
        {error && <p role="alert" className="w-full text-sm text-level-red-ink">{t("errorGeneric")}</p>}
      </form>
    </section>
  );
}
