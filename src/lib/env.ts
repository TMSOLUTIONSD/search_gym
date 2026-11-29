/**
 * Environment access. Values are read lazily (never at module load) so that
 * `next build` succeeds even when no environment variables are configured.
 */

export function publicEnv() {
  return {
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    supabaseAnonKey:
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
      "",
    mapTilerKey: process.env.NEXT_PUBLIC_MAPTILER_KEY ?? "",
  };
}

export function isSupabaseConfigured(): boolean {
  const { supabaseUrl, supabaseAnonKey } = publicEnv();
  return supabaseUrl.length > 0 && supabaseAnonKey.length > 0;
}

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

/** Server-only secret key (new `sb_secret_…` or legacy service_role JWT). */
export function supabaseSecretKey(): string {
  const value =
    process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!value) throw new Error("Missing SUPABASE_SECRET_KEY");
  return value;
}

export function simulatorEnabled(): boolean {
  return process.env.SIMULATOR_ENABLED === "true";
}

export function simulatorSeed(): string {
  return process.env.SIMULATOR_SEED || "search-gym";
}

export function deploymentVersion(): string {
  const sha = process.env.VERCEL_GIT_COMMIT_SHA;
  return sha ? sha.slice(0, 7) : process.env.npm_package_version ?? "dev";
}
