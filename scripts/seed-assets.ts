/**
 * Uploads placeholder reference images (SVG drawings of an empty gym floor —
 * no people) for the seeded cameras into the private "camera-references"
 * bucket. Local only: `pnpm seed:assets`.
 */
import { scriptClient } from "./_db";

const PALETTE = ["#d8dee6", "#cfd8e3", "#dfe5d8", "#e6dfd3"];
const esc = (s: string) => s.replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`);

function svg(cameraName: string, gymName: string, w: number, h: number, i: number): string {
  const racks = Array.from({ length: 6 }, (_, k) => {
    const x = 120 + k * ((w - 240) / 5);
    return `<rect x="${x - 30}" y="${h * 0.5}" width="60" height="${h * 0.22}" rx="6" fill="#9aa5b1"/>`;
  }).join("");
  const lines = Array.from({ length: 12 }, (_, k) =>
    `<line x1="${(w / 11) * k}" y1="${h * 0.32}" x2="${(w / 11) * k * 1.3 - w * 0.15}" y2="${h}"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" fill="${PALETTE[i % PALETTE.length]}"/>
  <polygon points="0,${h * 0.32} ${w},${h * 0.32} ${w},${h} 0,${h}" fill="#b9c2cc"/>
  <g stroke="#a3adb8" stroke-width="2">${lines}</g>
  ${racks}
  <rect x="${w * 0.08}" y="${h * 0.12}" width="${w * 0.84}" height="${h * 0.14}" fill="#eef1f4" stroke="#a3adb8"/>
  <text x="24" y="${h - 24}" font-family="monospace" font-size="22" fill="#4b5563">${esc(gymName)} · ${esc(cameraName)} · placeholder</text>
</svg>`;
}

async function main() {
  const db = scriptClient();
  const { data: cameras, error } = await db
    .from("cameras")
    .select("id, name, reference_image_path, width, height, gyms(name)");
  if (error) throw error;
  let uploaded = 0;
  for (const [i, cam] of (cameras ?? []).entries()) {
    if (!cam.reference_image_path) continue;
    const gymName = (cam.gyms as unknown as { name: string } | null)?.name ?? "";
    const body = svg(cam.name as string, gymName, cam.width as number, cam.height as number, i);
    const { error: upErr } = await db.storage
      .from("camera-references")
      .upload(cam.reference_image_path as string, new Blob([body], { type: "image/svg+xml" }), {
        upsert: true,
        contentType: "image/svg+xml",
      });
    if (upErr) throw upErr;
    uploaded++;
  }
  console.log(`Uploaded ${uploaded} placeholder image(s).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
