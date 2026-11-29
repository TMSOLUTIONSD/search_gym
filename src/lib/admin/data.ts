import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Polygon } from "@/lib/geometry";
import type { OpeningHours } from "@/lib/simulator/simulate";

export interface AdminGymRow {
  id: string;
  slug: string;
  name: string;
  city: string;
  district: string;
  is_active: boolean;
  zones: number;
  cameras: number;
}

export async function adminListGyms(): Promise<AdminGymRow[]> {
  const { data, error } = await createAdminClient()
    .from("gyms")
    .select("id, slug, name, city, district, is_active, zones(count), cameras(count)")
    .order("name");
  if (error) throw new Error(error.message);
  return (data ?? []).map((g) => ({
    id: g.id, slug: g.slug, name: g.name, city: g.city, district: g.district, is_active: g.is_active,
    zones: (g.zones as unknown as { count: number }[])[0]?.count ?? 0,
    cameras: (g.cameras as unknown as { count: number }[])[0]?.count ?? 0,
  }));
}

export interface AdminGym {
  id: string;
  slug: string;
  name: string;
  address: string;
  city: string;
  district: string;
  timezone: string;
  is_active: boolean;
  lat: number;
  lng: number;
  opening_hours: OpeningHours;
}

export interface AdminCamera {
  id: string;
  name: string;
  width: number;
  height: number;
  reference_image_path: string | null;
  /** Short-lived signed URL (private bucket). */
  imageUrl: string | null;
}

export interface AdminZone {
  id: string;
  gym_id: string;
  camera_id: string;
  name: string;
  kind: string;
  sort_order: number;
  color: string;
  capacity: number;
  correction_factor: number;
  threshold_yellow: number;
  threshold_red: number;
  polygon: Polygon;
}

export interface AdminSource {
  id: string;
  type: string;
  name: string;
  api_key_prefix: string | null;
  is_active: boolean;
  last_seen_at: string | null;
}

export async function adminGetGym(id: string) {
  const db = createAdminClient();
  const [gym, cameras, zones, sources] = await Promise.all([
    db.from("gyms").select("id, slug, name, address, city, district, timezone, is_active, lat, lng, opening_hours").eq("id", id).maybeSingle(),
    db.from("cameras").select("id, name, width, height, reference_image_path").eq("gym_id", id).order("created_at"),
    db.from("zones").select("id, gym_id, camera_id, name, kind, sort_order, color, capacity, correction_factor, threshold_yellow, threshold_red, polygon").eq("gym_id", id).order("sort_order"),
    db.from("data_sources").select("id, type, name, api_key_prefix, is_active, last_seen_at").eq("gym_id", id).order("created_at"),
  ]);
  for (const r of [gym, cameras, zones, sources]) if (r.error) throw new Error(r.error.message);
  if (!gym.data) return null;

  const paths = (cameras.data ?? []).map((c) => c.reference_image_path).filter((p): p is string => !!p);
  const signed = new Map<string, string>();
  if (paths.length) {
    const { data } = await db.storage.from("camera-references").createSignedUrls(paths, 60 * 60);
    for (const s of data ?? []) if (s.path && s.signedUrl) signed.set(s.path, s.signedUrl);
  }
  return {
    gym: gym.data as AdminGym,
    cameras: (cameras.data ?? []).map((c) => ({ ...c, imageUrl: c.reference_image_path ? signed.get(c.reference_image_path) ?? null : null })) as AdminCamera[],
    zones: (zones.data ?? []).map((z) => ({ ...z, correction_factor: Number(z.correction_factor) })) as AdminZone[],
    sources: (sources.data ?? []) as AdminSource[],
  };
}
