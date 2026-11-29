/**
 * Creates a data source with an API key for a gym and prints the key ONCE.
 *
 *   pnpm create-source <gym-slug> [camera_agent|turnstile|sensor] [name]
 */
import { generateApiKey, hashApiKey } from "@/lib/ingest/api-key";
import { scriptClient } from "./_db";

async function main() {
  const [slug, type = "camera_agent", name = "Agente de cámaras"] = process.argv.slice(2);
  if (!slug) {
    console.error("usage: pnpm create-source <gym-slug> [type] [name]");
    process.exit(1);
  }
  const db = scriptClient();
  const { data: gym, error } = await db.from("gyms").select("id, name").eq("slug", slug).single();
  if (error) throw error;

  const key = generateApiKey();
  const { data: source, error: insErr } = await db
    .from("data_sources")
    .insert({ gym_id: gym.id, type, name, api_key_hash: hashApiKey(key), api_key_prefix: key.slice(0, 8) })
    .select("id")
    .single();
  if (insErr) throw insErr;

  console.log(`Gym:       ${gym.name}`);
  console.log(`source_id: ${source.id}`);
  console.log(`API key:   ${key}`);
  console.log("Store the key now: it is not saved and cannot be shown again.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
