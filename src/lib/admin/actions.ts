"use server";

import { refresh } from "next/cache";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { redirect } from "@/i18n/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { generateApiKey, hashApiKey } from "@/lib/ingest/api-key";
import { isValidPolygon, polygonsOverlap, type Polygon } from "@/lib/geometry";
import { getAdmin, requireAdminAction } from "./auth";

/* ── auth ─────────────────────────────────────────────────────────────── */

export type SignInState = { error?: "invalid" | "notAdmin" } | null;

export async function signIn(_prev: SignInState, form: FormData): Promise<SignInState> {
  const parsed = z
    .object({ email: z.email(), password: z.string().min(1).max(200) })
    .safeParse({ email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return { error: "invalid" };
  const supabase = await createServerSupabase();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: "invalid" };
  if (!(await getAdmin())) {
    await supabase.auth.signOut();
    return { error: "notAdmin" };
  }
  redirect({ href: "/admin", locale: await getLocale() });
  return null;
}

export async function signOut() {
  const supabase = await createServerSupabase();
  await supabase.auth.signOut();
  redirect({ href: "/admin/login", locale: await getLocale() });
}

/* ── gyms ─────────────────────────────────────────────────────────────── */

const DAYS = ["1", "2", "3", "4", "5", "6", "7"] as const;
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

const gymSchema = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1).max(120),
  slug: z.string().trim().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(80),
  address: z.string().trim().min(1).max(200),
  city: z.string().trim().min(1).max(80),
  district: z.string().trim().min(1).max(80),
  timezone: z.string().refine((tz) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  }, "timezoneInvalid"),
  is_active: z.boolean(),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});

export type GymFormState = { ok?: boolean; errors?: Record<string, string> } | null;

export async function saveGym(_prev: GymFormState, form: FormData): Promise<GymFormState> {
  await requireAdminAction();
  const parsed = gymSchema.safeParse({
    id: form.get("id") || undefined,
    name: form.get("name"),
    slug: form.get("slug"),
    address: form.get("address"),
    city: form.get("city"),
    district: form.get("district"),
    timezone: form.get("timezone"),
    is_active: form.get("is_active") === "on",
    lat: form.get("lat"),
    lng: form.get("lng"),
  });
  const errors: Record<string, string> = {};
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      errors[String(issue.path[0])] = issue.message === "timezoneInvalid" ? "timezoneInvalid" : "invalid";
    }
  }
  const hours: Record<string, [string, string] | null> = {};
  for (const d of DAYS) {
    if (form.get(`closed_${d}`) === "on") {
      hours[d] = null;
      continue;
    }
    const open = time.safeParse(form.get(`open_${d}`));
    const close = time.safeParse(form.get(`close_${d}`));
    if (!open.success || !close.success || close.data <= open.data) {
      errors[`hours_${d}`] = "hoursInvalid";
    } else {
      hours[d] = [open.data, close.data];
    }
  }
  if (!parsed.success || Object.keys(errors).length > 0) return { errors };

  const { id, lat, lng, ...fields } = parsed.data;
  const row = { ...fields, opening_hours: hours, location: `SRID=4326;POINT(${lng} ${lat})` };
  const db = createAdminClient();
  const res = id
    ? await db.from("gyms").update(row).eq("id", id).select("id").single()
    : await db.from("gyms").insert(row).select("id").single();
  if (res.error) {
    if (res.error.code === "23505") return { errors: { slug: "slugTaken" } };
    return { errors: { form: "generic" } };
  }
  if (!id) redirect({ href: `/admin/gyms/${res.data.id}`, locale: await getLocale() });
  refresh();
  return { ok: true };
}

/* ── cameras ──────────────────────────────────────────────────────────── */

export type ActionResult = { ok: true } | { ok: false; error: string };

export async function createCamera(gymId: string, name: string): Promise<ActionResult> {
  await requireAdminAction();
  const parsed = z.object({ gymId: z.uuid(), name: z.string().trim().min(1).max(80) }).safeParse({ gymId, name });
  if (!parsed.success) return { ok: false, error: "invalid" };
  const { error } = await createAdminClient().from("cameras").insert({ gym_id: gymId, name: parsed.data.name });
  if (error) return { ok: false, error: "generic" };
  refresh();
  return { ok: true };
}

/** Called after the browser uploaded the image to the private bucket. */
export async function setCameraImage(cameraId: string, path: string, width: number, height: number): Promise<ActionResult> {
  await requireAdminAction();
  const parsed = z
    .object({ cameraId: z.uuid(), path: z.string().max(300), width: z.number().int().positive().max(10000), height: z.number().int().positive().max(10000) })
    .safeParse({ cameraId, path, width, height });
  if (!parsed.success) return { ok: false, error: "invalid" };
  const db = createAdminClient();
  const { data: cam } = await db.from("cameras").select("gym_id, reference_image_path").eq("id", cameraId).maybeSingle();
  // The object must live under this camera's gym folder.
  if (!cam || !path.startsWith(`${cam.gym_id}/`)) return { ok: false, error: "invalid" };
  const { error } = await db.from("cameras").update({ reference_image_path: path, width, height }).eq("id", cameraId);
  if (error) return { ok: false, error: "generic" };
  // Remove the replaced image so private storage does not accumulate files.
  if (cam.reference_image_path && cam.reference_image_path !== path) {
    await db.storage.from("camera-references").remove([cam.reference_image_path]);
  }
  refresh();
  return { ok: true };
}

export async function deleteCamera(cameraId: string): Promise<ActionResult> {
  await requireAdminAction();
  if (!z.uuid().safeParse(cameraId).success) return { ok: false, error: "invalid" };
  const db = createAdminClient();
  const { count } = await db.from("zones").select("id", { count: "exact", head: true }).eq("camera_id", cameraId);
  if ((count ?? 0) > 0) return { ok: false, error: "hasZones" };
  const { data: cam } = await db.from("cameras").select("reference_image_path").eq("id", cameraId).maybeSingle();
  const { error } = await db.from("cameras").delete().eq("id", cameraId);
  if (error) return { ok: false, error: "generic" };
  if (cam?.reference_image_path) await db.storage.from("camera-references").remove([cam.reference_image_path]);
  refresh();
  return { ok: true };
}

/* ── zones ────────────────────────────────────────────────────────────── */

const zoneSchema = z
  .object({
    id: z.uuid().optional(),
    gym_id: z.uuid(),
    camera_id: z.uuid(),
    name: z.string().trim().min(1).max(80),
    kind: z.enum(["chest_back", "legs", "arms", "core_cardio", "cardio", "free_weights", "functional", "machines"]),
    sort_order: z.number().int().min(0).max(999),
    color: z.string().regex(/^#[0-9a-f]{6}$/i),
    capacity: z.number().int().min(1).max(10000),
    correction_factor: z.number().min(0.1).max(5),
    threshold_yellow: z.number().int().min(1).max(99),
    threshold_red: z.number().int().min(2).max(100),
    polygon: z.unknown().refine(isValidPolygon, "polygonRequired"),
  })
  .refine((z) => z.threshold_yellow < z.threshold_red, { path: ["threshold_red"], message: "thresholdsInvalid" });

export type ZoneInput = z.input<typeof zoneSchema>;
export type SaveZoneResult =
  | { ok: true; id: string; overlaps: string[] }
  | { ok: false; errors: Record<string, string> };

export async function saveZone(input: ZoneInput): Promise<SaveZoneResult> {
  await requireAdminAction();
  const parsed = zoneSchema.safeParse(input);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const i of parsed.error.issues) errors[String(i.path[0])] = ["thresholdsInvalid", "polygonRequired"].includes(i.message) ? i.message : "invalid";
    return { ok: false, errors };
  }
  const { id, ...row } = parsed.data;
  const db = createAdminClient();
  // The camera must belong to the same gym (also enforced by a composite FK).
  const { data: cam } = await db.from("cameras").select("id").eq("id", row.camera_id).eq("gym_id", row.gym_id).maybeSingle();
  if (!cam) return { ok: false, errors: { camera_id: "invalid" } };
  if (id) {
    const { data: existing } = await db.from("zones").select("gym_id").eq("id", id).maybeSingle();
    if (!existing || existing.gym_id !== row.gym_id) return { ok: false, errors: { form: "invalid" } };
  }
  const res = id
    ? await db.from("zones").update(row).eq("id", id).select("id").single()
    : await db.from("zones").insert(row).select("id").single();
  if (res.error) return { ok: false, errors: { form: "generic" } };

  // Overlap is a warning, not an error: report zones on the same camera.
  const { data: siblings } = await db
    .from("zones")
    .select("id, name, polygon")
    .eq("camera_id", row.camera_id)
    .neq("id", res.data.id);
  const overlaps = (siblings ?? [])
    .filter((s) => isValidPolygon(s.polygon) && polygonsOverlap(row.polygon as Polygon, s.polygon as Polygon))
    .map((s) => s.name as string);
  refresh();
  return { ok: true, id: res.data.id as string, overlaps };
}

export async function deleteZone(zoneId: string): Promise<ActionResult> {
  await requireAdminAction();
  if (!z.uuid().safeParse(zoneId).success) return { ok: false, error: "invalid" };
  const { error } = await createAdminClient().from("zones").delete().eq("id", zoneId);
  if (error) return { ok: false, error: "generic" };
  refresh();
  return { ok: true };
}

/* ── data sources ─────────────────────────────────────────────────────── */

export type CreateSourceResult = { ok: true; id: string; apiKey: string } | { ok: false; error: string };

/** Creates a source and returns its API key ONCE (only the hash is stored). */
export async function createDataSource(gymId: string, type: string, name: string): Promise<CreateSourceResult> {
  await requireAdminAction();
  const parsed = z
    .object({ gymId: z.uuid(), type: z.enum(["camera_agent", "turnstile", "sensor"]), name: z.string().trim().min(1).max(80) })
    .safeParse({ gymId, type, name });
  if (!parsed.success) return { ok: false, error: "invalid" };
  const apiKey = generateApiKey();
  const { data, error } = await createAdminClient()
    .from("data_sources")
    .insert({
      gym_id: gymId,
      type,
      name: parsed.data.name,
      api_key_hash: hashApiKey(apiKey),
      api_key_prefix: apiKey.slice(0, 8),
      capabilities: { interval_s: 300, zones: "all" },
    })
    .select("id")
    .single();
  if (error) return { ok: false, error: "generic" };
  refresh();
  return { ok: true, id: data.id as string, apiKey };
}

export async function setDataSourceActive(sourceId: string, active: boolean): Promise<ActionResult> {
  await requireAdminAction();
  if (!z.uuid().safeParse(sourceId).success) return { ok: false, error: "invalid" };
  const { error } = await createAdminClient().from("data_sources").update({ is_active: active }).eq("id", sourceId);
  if (error) return { ok: false, error: "generic" };
  refresh();
  return { ok: true };
}
