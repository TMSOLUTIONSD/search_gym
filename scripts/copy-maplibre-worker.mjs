// Copies MapLibre's web worker to /public so it is served at a stable URL.
// MapLibre 6 resolves its worker relative to its own module at runtime, which
// does not survive bundling; the map calls setWorkerUrl() with this file.
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const pkgPath = require.resolve("maplibre-gl/package.json");
const { version } = JSON.parse(readFileSync(pkgPath, "utf8"));
const src = path.join(path.dirname(pkgPath), "dist", "maplibre-gl-worker.mjs");
const outDir = path.join(process.cwd(), "public", "maplibre");
mkdirSync(outDir, { recursive: true });
copyFileSync(src, path.join(outDir, `maplibre-gl-worker-${version}.mjs`));
console.log(`maplibre worker ${version} → public/maplibre/`);
