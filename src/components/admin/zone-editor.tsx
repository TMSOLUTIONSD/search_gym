"use client";

import { Plus, Save, Trash2, TriangleAlert, Undo2, Eraser, PenLine, Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { deleteZone, saveZone, type ZoneInput } from "@/lib/admin/actions";
import type { AdminCamera, AdminZone } from "@/lib/admin/data";
import { clamp01, dedupe, isValidPolygon, polygonsOverlap, round4, type Point } from "@/lib/geometry";
import { cn } from "@/lib/utils";

const KINDS = ["chest_back", "legs", "arms", "core_cardio", "cardio", "free_weights", "functional", "machines"] as const;
const COLORS = ["#16a34a", "#2563eb", "#d97706", "#db2777", "#7c3aed", "#0891b2"];
const NEW = "__new__";

type Draft = Omit<AdminZone, "id"> & { id?: string; drawing: boolean };

const toDraft = (z: AdminZone): Draft => ({ ...z, drawing: false });

export function ZoneEditor({
  gymId,
  camera,
  cameras,
  zones,
}: {
  gymId: string;
  camera: AdminCamera;
  cameras: AdminCamera[];
  zones: AdminZone[];
}) {
  const t = useTranslations("Admin");
  const tk = useTranslations("ZoneKind");
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef<number | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverOverlaps, setServerOverlaps] = useState<string[]>([]);
  const [status, setStatus] = useState<"idle" | "saved" | "error">("idle");
  // Saved copies, shown until the refreshed server data includes them.
  const [saved, setSaved] = useState<Record<string, AdminZone>>({});
  const [pending, start] = useTransition();

  const W = camera.width;
  const H = camera.height;
  const allZones = [
    ...zones.map((z) => (saved[z.id] && saved[z.id] !== z ? { ...z, ...saved[z.id] } : z)),
    ...Object.values(saved).filter((s) => !zones.some((z) => z.id === s.id)),
  ];
  const onCamera = allZones.filter((z) => z.camera_id === camera.id);
  const fromProps = selected ? allZones.find((z) => z.id === selected) : undefined;
  const current: Draft | null = selected ? drafts[selected] ?? (fromProps ? toDraft(fromProps) : null) : null;
  const dirty = !!(selected && drafts[selected]);

  const update = (patch: Partial<Draft>) => {
    if (!selected || !current) return;
    setDrafts((d) => ({ ...d, [selected]: { ...current, ...patch } }));
    setStatus("idle");
  };

  const startNew = () => {
    const maxOrder = Math.max(0, ...allZones.map((z) => z.sort_order));
    setDrafts((d) => ({
      ...d,
      [NEW]: {
        gym_id: gymId, camera_id: camera.id, name: "", kind: "functional", sort_order: maxOrder + 1,
        color: COLORS[onCamera.length % COLORS.length], capacity: 20, correction_factor: 1,
        threshold_yellow: 31, threshold_red: 70, polygon: [], drawing: true,
      },
    }));
    setSelected(NEW);
    setErrors({});
    setServerOverlaps([]);
  };

  // Live overlap check against the other zones of this camera.
  const overlaps = useMemo(() => {
    if (!current || current.polygon.length < 3) return [];
    return onCamera
      .filter((z) => z.id !== selected)
      .map((z) => drafts[z.id] ?? toDraft(z))
      .filter((z) => isValidPolygon(z.polygon) && polygonsOverlap(current.polygon, z.polygon))
      .map((z) => z.name);
  }, [current, onCamera, drafts, selected]);

  const toNorm = (e: { clientX: number; clientY: number }): Point => {
    const r = svgRef.current!.getBoundingClientRect();
    return [round4(clamp01((e.clientX - r.left) / r.width)), round4(clamp01((e.clientY - r.top) / r.height))];
  };

  const setPoint = (i: number, p: Point) => {
    if (!current) return;
    const poly = current.polygon.slice();
    poly[i] = p;
    update({ polygon: poly });
  };

  const save = () => {
    if (!current) return;
    start(async () => {
      const { drawing: _drawing, id, ...rest } = current;
      void _drawing;
      const res = await saveZone({ ...rest, kind: rest.kind as ZoneInput["kind"], id: selected === NEW ? undefined : id ?? selected ?? undefined });
      if (res.ok) {
        setSaved((m) => ({ ...m, [res.id]: { ...rest, id: res.id } as AdminZone }));
        setDrafts((d) => {
          const next = { ...d };
          delete next[selected!];
          return next;
        });
        setSelected(res.id);
        setErrors({});
        setServerOverlaps(res.overlaps);
        setStatus("saved");
      } else {
        setErrors(res.errors);
        setStatus("error");
      }
    });
  };

  const remove = () => {
    if (!current || !selected) return;
    if (selected === NEW) {
      setDrafts((d) => {
        const next = { ...d };
        delete next[NEW];
        return next;
      });
      setSelected(null);
      return;
    }
    if (!window.confirm(t("zones.confirmDelete", { name: current.name }))) return;
    start(async () => {
      const res = await deleteZone(selected);
      if (res.ok) {
        setSaved((m) => {
          const next = { ...m };
          delete next[selected];
          return next;
        });
        setSelected(null);
      }
      else setStatus("error");
    });
  };

  const err = (f: string) => {
    const code = errors[f];
    if (!code) return null;
    const msg = code === "thresholdsInvalid" ? t("zones.thresholdsInvalid") : code === "polygonRequired" ? t("zones.polygonRequired") : t("errorValidation");
    return <p className="text-xs text-level-red-ink">{msg}</p>;
  };

  const shown = [
    ...onCamera.map((z) => ({ key: z.id, zone: drafts[z.id] ?? toDraft(z) })),
    ...(drafts[NEW] && drafts[NEW].camera_id === camera.id ? [{ key: NEW, zone: drafts[NEW] }] : []),
  ];

  if (!camera.imageUrl) {
    return <p className="rounded-2xl border bg-card p-5 text-muted-foreground">{t("editor.noImage")}</p>;
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      {/* ── canvas ── */}
      <div className="grid content-start gap-3">
        <p className="text-sm text-muted-foreground">{t("editor.help")}</p>
        <div className="relative w-full overflow-hidden rounded-xl border bg-muted select-none" style={{ aspectRatio: `${W} / ${H}` }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- signed URL from a private bucket */}
          <img src={camera.imageUrl} alt="" className="absolute inset-0 size-full object-fill" draggable={false} />
          <svg
            ref={svgRef}
            viewBox={`0 0 ${W} ${H}`}
            className={cn("absolute inset-0 size-full touch-none", current?.drawing && "cursor-crosshair")}
            role="application"
            aria-label={t("editor.canvas", { camera: camera.name })}
            onClick={(e) => {
              if (!current?.drawing) return;
              update({ polygon: [...current.polygon, toNorm(e)] });
            }}
            onDoubleClick={() => {
              if (!current?.drawing) return;
              const poly = dedupe(current.polygon);
              if (poly.length >= 3) update({ polygon: poly, drawing: false });
              else update({ polygon: poly });
            }}
            onPointerMove={(e) => {
              if (dragging.current !== null) setPoint(dragging.current, toNorm(e));
            }}
            onPointerUp={() => {
              dragging.current = null;
            }}
          >
            {shown.map(({ key, zone }) => {
              const isSel = key === selected;
              const pts = zone.polygon.map(([x, y]) => `${x * W},${y * H}`).join(" ");
              if (zone.polygon.length === 0) return null;
              const closed = !(isSel && zone.drawing);
              const [cx, cy] = zone.polygon.reduce((a, p) => [a[0] + p[0] / zone.polygon.length, a[1] + p[1] / zone.polygon.length], [0, 0]);
              return (
                <g key={key} onClick={(e) => { if (!current?.drawing && !isSel) { e.stopPropagation(); setSelected(key); setServerOverlaps([]); setStatus("idle"); } }}>
                  {closed ? (
                    <polygon points={pts} fill={zone.color} fillOpacity={isSel ? 0.35 : 0.2} stroke={zone.color} strokeWidth={isSel ? 4 : 2} className={cn(!isSel && "cursor-pointer")} />
                  ) : (
                    <polyline points={pts} fill="none" stroke={zone.color} strokeWidth={4} strokeDasharray="10 6" />
                  )}
                  {closed && (
                    <text x={cx * W} y={cy * H} textAnchor="middle" fontSize={Math.max(16, W / 50)} fontWeight={700} fill="#111" stroke="#fff" strokeWidth={4} paintOrder="stroke">
                      {zone.name || "…"}
                    </text>
                  )}
                </g>
              );
            })}
            {current?.polygon.map(([x, y], i) => (
              <circle
                key={i}
                cx={x * W}
                cy={y * H}
                r={Math.max(8, W / 120)}
                fill="#fff"
                stroke={current.color}
                strokeWidth={4}
                tabIndex={0}
                role="button"
                aria-label={t("editor.vertex", { n: i + 1, zone: current.name || "…" })}
                className="cursor-grab outline-none focus:stroke-black"
                onClick={(e) => e.stopPropagation()}
                onDoubleClick={(e) => {
                  // While drawing, a double click on the last point closes the polygon.
                  if (!current.drawing) e.stopPropagation();
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  (e.target as Element).setPointerCapture(e.pointerId);
                  dragging.current = i;
                }}
                onKeyDown={(e) => {
                  const step = e.shiftKey ? 0.02 : 0.005;
                  const moves: Record<string, Point> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
                  if (moves[e.key]) {
                    e.preventDefault();
                    setPoint(i, [round4(clamp01(x + moves[e.key][0])), round4(clamp01(y + moves[e.key][1]))]);
                  } else if (e.key === "Delete" || e.key === "Backspace") {
                    e.preventDefault();
                    update({ polygon: current.polygon.filter((_, j) => j !== i) });
                  }
                }}
              />
            ))}
          </svg>
        </div>

        {current && (
          <div className="flex flex-wrap items-center gap-2">
            {current.drawing ? (
              <>
                <span className="text-sm font-medium" aria-live="polite">{t("editor.drawing", { count: current.polygon.length })}</span>
                <Button type="button" variant="outline" className="h-9" disabled={current.polygon.length === 0} onClick={() => update({ polygon: current.polygon.slice(0, -1) })}>
                  <Undo2 className="size-4" aria-hidden="true" /> {t("editor.undo")}
                </Button>
                <Button type="button" className="h-9" disabled={current.polygon.length < 3} onClick={() => update({ polygon: dedupe(current.polygon), drawing: false })}>
                  <Check className="size-4" aria-hidden="true" /> {t("editor.finish")}
                </Button>
              </>
            ) : (
              <Button type="button" variant="outline" className="h-9" onClick={() => update({ polygon: [], drawing: true })}>
                <PenLine className="size-4" aria-hidden="true" /> {current.polygon.length ? t("editor.redraw") : t("editor.draw")}
              </Button>
            )}
            <Button type="button" variant="ghost" className="h-9" disabled={current.polygon.length === 0} onClick={() => update({ polygon: [], drawing: true })}>
              <Eraser className="size-4" aria-hidden="true" /> {t("editor.clear")}
            </Button>
          </div>
        )}
        {[...new Set([...overlaps, ...serverOverlaps])].map((name) => (
          <p key={name} role="alert" className="flex items-center gap-2 rounded-lg border border-level-yellow/60 bg-level-yellow-soft p-2 text-sm text-level-yellow-ink">
            <TriangleAlert className="size-4 shrink-0" aria-hidden="true" /> {t("zones.overlap", { other: name })}
          </p>
        ))}
      </div>

      {/* ── side panel ── */}
      <div className="grid content-start gap-4">
        <section aria-labelledby="zone-list" className="grid gap-2">
          <h2 id="zone-list" className="font-semibold">{t("zones.list")}</h2>
          <ul className="grid gap-1">
            {shown.map(({ key, zone }) => (
              <li key={key}>
                <button
                  type="button"
                  aria-current={key === selected}
                  onClick={() => { setSelected(key); setServerOverlaps([]); setStatus("idle"); setErrors({}); }}
                  className="flex w-full items-center gap-2 rounded-lg border bg-card px-3 py-2 text-left text-sm hover:bg-muted aria-[current=true]:border-primary aria-[current=true]:bg-muted"
                >
                  <span className="size-3 shrink-0 rounded-sm" style={{ background: zone.color }} aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate font-medium">{zone.name || "…"}</span>
                  <span className="text-xs text-muted-foreground">
                    {zone.polygon.length >= 3 ? t("zones.points", { count: zone.polygon.length }) : t("zones.noPolygon")}
                  </span>
                  {drafts[key] && <span className="size-2 rounded-full bg-level-yellow" title={t("editor.unsaved")} />}
                </button>
              </li>
            ))}
          </ul>
          <Button type="button" variant="outline" className="h-9" onClick={startNew} disabled={!!drafts[NEW]}>
            <Plus className="size-4" aria-hidden="true" /> {t("zones.new")}
          </Button>
        </section>

        {!current ? (
          <p className="text-sm text-muted-foreground">{t("editor.select")}</p>
        ) : (
          <form
            className="grid gap-3 rounded-2xl border bg-card p-4"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <label className="grid gap-1 text-sm font-medium">
              {t("zones.name")}
              <Input value={current.name} onChange={(e) => update({ name: e.target.value })} required maxLength={80} aria-invalid={!!errors.name} />
              {err("name")}
            </label>
            <label className="grid gap-1 text-sm font-medium">
              {t("zones.kind")}
              <select value={current.kind} onChange={(e) => update({ kind: e.target.value })} className="h-9 rounded-lg border bg-card px-2 font-normal">
                {KINDS.map((k) => <option key={k} value={k}>{tk(k)}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-sm font-medium">
              {t("zones.camera")}
              <select value={current.camera_id} onChange={(e) => update({ camera_id: e.target.value })} className="h-9 rounded-lg border bg-card px-2 font-normal">
                {cameras.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <span className="text-xs font-normal text-muted-foreground">{t("zones.oneCamera")}</span>
              {err("camera_id")}
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="grid gap-1 text-sm font-medium">
                {t("zones.capacity")}
                <Input type="number" min={1} value={current.capacity} onChange={(e) => update({ capacity: Number(e.target.value) })} aria-invalid={!!errors.capacity} />
                {err("capacity")}
              </label>
              <label className="grid gap-1 text-sm font-medium">
                {t("zones.correction")}
                <Input type="number" min={0.1} max={5} step={0.05} value={current.correction_factor} onChange={(e) => update({ correction_factor: Number(e.target.value) })} aria-invalid={!!errors.correction_factor} />
                {err("correction_factor")}
              </label>
            </div>
            <p className="-mt-1 text-xs text-muted-foreground">{t("zones.correctionHelp")}</p>
            <div className="grid grid-cols-2 gap-3">
              <label className="grid gap-1 text-sm font-medium">
                {t("zones.yellow")}
                <Input type="number" min={1} max={99} value={current.threshold_yellow} onChange={(e) => update({ threshold_yellow: Number(e.target.value) })} />
              </label>
              <label className="grid gap-1 text-sm font-medium">
                {t("zones.red")}
                <Input type="number" min={2} max={100} value={current.threshold_red} onChange={(e) => update({ threshold_red: Number(e.target.value) })} aria-invalid={!!errors.threshold_red} />
              </label>
            </div>
            {err("threshold_red")}
            <div className="grid grid-cols-2 gap-3">
              <label className="grid gap-1 text-sm font-medium">
                {t("zones.color")}
                <input type="color" value={current.color} onChange={(e) => update({ color: e.target.value })} className="h-9 w-full rounded-lg border bg-card" />
              </label>
              <label className="grid gap-1 text-sm font-medium">
                {t("zones.order")}
                <Input type="number" min={0} value={current.sort_order} onChange={(e) => update({ sort_order: Number(e.target.value) })} />
              </label>
            </div>
            {err("polygon")}
            <div className="flex flex-wrap items-center gap-2" aria-live="polite">
              <Button type="submit" className="h-9" disabled={pending || current.drawing}>
                <Save className="size-4" aria-hidden="true" /> {pending ? t("saving") : t("zones.save")}
              </Button>
              <Button type="button" variant="destructive" className="h-9" disabled={pending} onClick={remove}>
                <Trash2 className="size-4" aria-hidden="true" /> {t("delete")}
              </Button>
              {status === "saved" && !dirty && <span className="text-sm text-level-green-ink">{t("saved")}</span>}
              {status === "error" && <span role="alert" className="text-sm text-level-red-ink">{errors.form ? t("errorGeneric") : t("errorValidation")}</span>}
              {dirty && <span className="text-xs text-muted-foreground">{t("editor.unsaved")}</span>}
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
