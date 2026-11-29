import "server-only";
import { cache } from "react";
import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export interface AdminUser {
  id: string;
  email: string | null;
}

/** Signed-in user that is listed in public.admins, or null. */
export const getAdmin = cache(async (): Promise<AdminUser | null> => {
  const supabase = await createServerSupabase();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  const { data: row } = await createAdminClient()
    .from("admins")
    .select("user_id")
    .eq("user_id", data.user.id)
    .maybeSingle();
  return row ? { id: data.user.id, email: data.user.email ?? null } : null;
});

/** For pages: redirect to the login form when not an admin. */
export async function requireAdminPage(): Promise<AdminUser> {
  const admin = await getAdmin();
  if (!admin) redirect({ href: "/admin/login", locale: await getLocale() });
  return admin!;
}

/** For server actions: throws when the caller is not an admin. */
export async function requireAdminAction(): Promise<AdminUser> {
  const admin = await getAdmin();
  if (!admin) throw new Error("Forbidden");
  return admin;
}
