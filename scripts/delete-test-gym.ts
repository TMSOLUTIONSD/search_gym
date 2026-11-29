/**
 * Removes a gym created by the admin smoke test (and its private images).
 *   pnpm tsx scripts/delete-test-gym.ts <slug>
 * Refuses to touch slugs that do not start with "prueba-".
 */
import { scriptClient } from "./_db";

async function main() {
  const slug = process.argv[2];
  if (!slug?.startsWith("prueba-")) throw new Error("only test gyms (slug prueba-*) can be deleted");
  const db = scriptClient();
  const { data: gym } = await db.from("gyms").select("id").eq("slug", slug).maybeSingle();
  if (!gym) return console.log("nothing to delete");
  const { data: files } = await db.storage.from("camera-references").list(gym.id);
  if (files?.length) await db.storage.from("camera-references").remove(files.map((f) => `${gym.id}/${f.name}`));
  const { error } = await db.from("gyms").delete().eq("id", gym.id);
  if (error) throw error;
  console.log(`deleted ${slug} (${files?.length ?? 0} image(s))`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
