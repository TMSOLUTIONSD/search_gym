import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { publicEnv, supabaseSecretKey } from "@/lib/env";

/**
 * Service-role client. Bypasses RLS. Server-only: this module throws at build
 * time if it is ever imported from a client component.
 */
export function createAdminClient(): SupabaseClient {
  const { supabaseUrl } = publicEnv();
  if (!supabaseUrl) throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL");
  return createClient(supabaseUrl, supabaseSecretKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
