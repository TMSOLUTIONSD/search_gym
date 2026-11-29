# Search Gym

MVP web **mobile-first** para consultar, sin registrarse, **lo llenas que están las zonas de entrenamiento** de cada gimnasio, con un semáforo que se renueva cada 5 minutos. Español (por defecto), inglés y ruso.

- Producción: `https://<tu-proyecto>.vercel.app`
- Estado del despliegue: `GET /api/health`
- Contrato de ingesta para fuentes de datos: [`docs/ingest.md`](docs/ingest.md)
- Modelo de datos y lógica de niveles: [`docs/architecture.md`](docs/architecture.md)

> Los datos de este MVP los genera un **conector simulado determinista**. En producción vendrán del agente de cámaras del gimnasio (u otras fuentes) por el mismo endpoint `/api/ingest`, sin cambiar el frontend ni el modelo de datos.

## Stack

Next.js 16 (App Router, TypeScript estricto) · Tailwind 4 · shadcn/ui · next-intl · Supabase (Postgres + PostGIS, Realtime, Storage privado, Auth) · MapLibre GL + MapTiler · Recharts · Vitest · Playwright. Desplegado en **Vercel Hobby** + **Supabase Free**.

## Cómo funciona

```
pg_cron (*/5) ──pg_net──▶ POST /api/simulate ─┐
                                              ├─▶ ingestReadings() ──▶ zone_readings ──Realtime──▶ navegador
agente / tornos ──────▶ POST /api/ingest ─────┘        (valida, calcula % y nivel)
lectura de la ficha ──▶ catch-up (≤ 60 min) ──┘
```

- **Latido**: una tarea `pg_cron` en Supabase llama cada 5 minutos a `/api/simulate` (cabecera `x-cron-secret`, secreto en Supabase Vault). No se usa Vercel Cron para esto.
- **Catch-up al leer**: al servir un gimnasio, si faltan bloques de 5 minutos (máx. 60 min) se generan en ese momento por la misma ruta de ingesta. Como el simulador es determinista y la ingesta es idempotente en `(zone_id, ts)`, latido y catch-up nunca se pisan.
- **Niveles**: `occupancy_pct = min(100, personas × factor_corrección / aforo × 100)`; verde < 31 ≤ amarillo < 70 ≤ rojo (configurable por zona), con histéresis de 3 puntos al bajar. El nivel del gimnasio es la media ponderada por aforo. Nunca se muestra un total de personas. Más de 15 min sin lecturas ⇒ gris, «Sin datos recientes».

## Desplegar en 15 minutos

Necesitas: cuenta de Supabase, cuenta de Vercel, este repositorio en GitHub, una clave gratuita de [MapTiler](https://cloud.maptiler.com/account/keys/), Node ≥ 20.9 y pnpm (`corepack enable`).

Elige ya el **nombre del proyecto de Vercel**: la URL será `https://<nombre>.vercel.app` y la necesitas en el paso 3.

### 1. Crear el proyecto en Supabase

1. *New project* en [supabase.com](https://supabase.com/dashboard). Región recomendada: **West EU (Ireland)** — las funciones de Vercel corren en Dublín (`vercel.json → regions: ["dub1"]`).
2. Guarda la **contraseña de la base de datos**.
3. En *Project Settings → API Keys* copia la **publishable key** (`sb_publishable_…`) y la **secret key** (`sb_secret_…`), y la *Project URL*.

### 2. Pasar las migraciones

```bash
pnpm install
cp .env.example .env.local      # y rellénalo (ver tabla de variables)
npx supabase login
npx supabase link --project-ref <ref-del-proyecto>
```

### 3. Meter los secretos en Vault y aplicar migraciones + semillas

El latido lee de Vault dos secretos: `app_url` y `cron_secret`. `supabase db push` los escribe desde tu entorno (ver `supabase/config.jsonc → db.vault`):

```bash
export APP_URL=https://<nombre>.vercel.app
export CRON_SECRET=$(openssl rand -hex 32)      # guárdalo: va también en Vercel
npx supabase db push --remote --include-seed -p '<contraseña-bd>'
```

Esto activa `postgis`, `pg_cron`, `pg_net` y `unaccent`, crea tablas, RLS, vistas, Realtime en `zone_readings`, el bucket privado `camera-references`, la tarea `simulate-every-5-min` y carga 5 gimnasios ficticios.

<details><summary>Alternativa: crear los secretos de Vault desde el SQL Editor</summary>

```sql
select vault.create_secret('https://<nombre>.vercel.app', 'app_url');
select vault.create_secret('<CRON_SECRET>', 'cron_secret');
-- para cambiarlos después:
-- select vault.update_secret((select id from vault.secrets where name = 'app_url'), 'https://…');
```
</details>

### 4. Importar el repositorio en Vercel

*Add New → Project →* importa el repo con el nombre elegido. Framework: Next.js (detectado). No cambies los comandos: `pnpm build` copia el worker de MapLibre y ejecuta `next build`, que **no necesita la base de datos**.

### 5. Variables de entorno (Production y Preview)

| Variable | Tipo | Valor |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | pública | Project URL de Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | pública | `sb_publishable_…` |
| `NEXT_PUBLIC_MAPTILER_KEY` | pública | clave de MapTiler (restríngela a tu dominio en MapTiler → *Allowed HTTP origins*) |
| `SUPABASE_SECRET_KEY` | **secreta** | `sb_secret_…` — salta RLS; **nunca** con prefijo `NEXT_PUBLIC_` |
| `CRON_SECRET` | **secreta** | el mismo del paso 3 (protege `/api/simulate` y `/api/keepalive`) |
| `SIMULATOR_SEED` | secreta | p. ej. `search-gym` (misma semilla ⇒ mismos valores) |
| `SIMULATOR_ENABLED` | secreta | `true` |

Los nombres antiguos `NEXT_PUBLIC_SUPABASE_ANON_KEY` / `SUPABASE_SERVICE_ROLE_KEY` también funcionan. Solo en local (scripts): `SUPABASE_DB_PASSWORD`, `APP_URL`, `ADMIN_TEST_EMAIL`, `ADMIN_TEST_PASSWORD`.

### 6. Desplegar

*Deploy*. Cada `git push` a `main` vuelve a desplegar.

### 7. Lanzar el relleno del histórico (una vez, en local)

```bash
pnpm seed:history         # 4 semanas de lecturas (~200 000) por la misma ruta de ingesta, ~2 min
pnpm seed:assets          # imágenes de referencia de ejemplo (sin personas) en el bucket privado
pnpm create-admin tu@correo.com   # usuario del editor /admin; imprime la contraseña una vez
```

### 8. Comprobar (checklist)

- [ ] `https://<nombre>.vercel.app/api/health` → `"status":"ok"`, `database.ok: true`.
- [ ] Tras ≤ 5 min, `last_reading_at` corresponde al bloque actual y `simulator.up_to_date: true`.
- [ ] En el SQL Editor: `select status_code, content from net._http_response order by id desc limit 3;` → `200` con `"status":"generated"`.
- [ ] La portada muestra mapa, lista y buscador; «Cerca de mí» filtra por radio.
- [ ] Una ficha muestra 4–6 zonas, la cuenta atrás y la gráfica de horas punta; con la página abierta las tarjetas cambian solas al llegar a 0.
- [ ] `/en` y `/ru` funcionan.
- [ ] `/admin` pide login; con el usuario de `create-admin` se pueden editar zonas.
- [ ] Ingesta: crea una fuente en `/admin` y prueba el `curl` de [`docs/ingest.md`](docs/ingest.md) → 200; con la clave de otro gimnasio → 403.
- [ ] Smoke test: `E2E_BASE_URL=https://<nombre>.vercel.app pnpm test:e2e`.

## Pausa del plan gratuito de Supabase

Supabase **pausa** los proyectos Free tras ~7 días de poca actividad. Para reducir el riesgo:

- Vercel Cron **diario** (permitido en Hobby) a `/api/keepalive` (`vercel.json`), autenticado con `CRON_SECRET`.
- Workflow diario de GitHub Actions (`.github/workflows/keepalive.yml`) como respaldo: añade los secretos del repositorio `APP_URL` y `CRON_SECRET`.
- El propio latido de pg_cron genera actividad cada 5 minutos.

**Esto reduce el riesgo pero no lo garantiza.** Si el proyecto se pausa, el latido se detiene y la app mostrará «Sin datos recientes» hasta reactivarlo desde el panel de Supabase (al volver, el catch-up rellena la última hora). **Para enseñarlo a un cliente real, lo seguro es el plan Pro de Supabase.**

## Desarrollo

```bash
pnpm dev               # http://localhost:3000 (usa la base de datos de .env.local)
pnpm test              # Vitest: niveles, histéresis, simulador, geometría, horas punta, i18n
pnpm typecheck && pnpm lint
pnpm test:e2e          # Playwright (arranca `pnpm start` en :3100; antes `pnpm build`)
```

| Script | Qué hace |
|---|---|
| `pnpm seed:history [--weeks N]` | Rellena N semanas (4 por defecto). Idempotente. |
| `pnpm seed:assets` | Sube imágenes de marcador de posición para las cámaras semilla. |
| `pnpm create-admin <email>` | Crea o promociona un usuario administrador. |
| `pnpm create-source <slug> [tipo] [nombre]` | Crea una fuente con API key (se muestra una vez). |
| `pnpm db:push` | `supabase db push --remote --include-seed`. |
| `npx tsx scripts/delete-test-gym.ts prueba-…` | Borra un gimnasio de prueba (solo slugs `prueba-*`). |

CI (GitHub Actions, en cada push): typecheck, lint, Vitest y build sin variables de entorno. El smoke test E2E se lanza a mano (`E2E smoke` → *Run workflow*).

### Variables de comportamiento

- `SIMULATOR_ENABLED=false`: `/api/simulate` responde `disabled` y el catch-up no genera nada; a los 15 minutos todas las zonas pasan a gris «Sin datos recientes». Las fuentes reales (`/api/ingest`) siguen funcionando.
- Sustituir el simulador por una fuente real: crea la fuente en `/admin`, apunta el agente a `/api/ingest` y desactiva la fuente «Simulador» del gimnasio. El frontend no cambia.

## Estructura

```
src/app/[locale]/(home)        portada: buscador, mapa, lista
src/app/[locale]/gym/[slug]    ficha, zonas, horas punta
src/app/[locale]/admin         editor interno (Supabase Auth, rol admin)
src/app/api/                   ingest · simulate · keepalive · health · gyms
src/lib/levels.ts              lógica de niveles (pura, con tests)
src/lib/ingest/                contrato y ruta única de ingesta
src/lib/connectors/            interfaz Connector + SimulatedConnector
src/lib/simulator/             simulate() determinista + runner (latido / catch-up)
supabase/migrations/           esquema, RLS, vistas, pg_cron, Vault, Storage
messages/{es,en,ru}.json       todos los textos de interfaz
```
