# Prompt para Claude Code — MVP "Search Gym" (ocupación de gimnasios por zonas)

> Adjunta junto a este prompt las 3 capturas del prototipo del cliente.

---

## 1. Contexto

Vas a construir el MVP de una app web **mobile-first** donde cualquier usuario, sin registrarse, busca gimnasios en un mapa y ve **lo llenas que están las zonas de entrenamiento de cada gimnasio**, con un semáforo que se actualiza cada 5 minutos.

En producción, los datos vendrán de las **cámaras de seguridad del gimnasio**:
- En cada cámara se dibujan polígonos (ROI), uno por zona.
- Cada zona se asigna a **una sola cámara** (la de mejor ángulo), para no contar dos veces a la misma persona.
- Un agente instalado en el gimnasio cuenta las personas dentro de cada polígono y envía a la plataforma un recuento cada 5 minutos. Ese agente **NO forma parte de este MVP**.

En este MVP los datos los genera un **conector simulado**. La arquitectura tiene que permitir enchufar más adelante el conector real de cámaras, u otras fuentes como tornos o sensores, **sin tocar el frontend ni el modelo de datos**.

Se muestran **niveles orientativos por zona**, no recuentos exactos. Nada de máquinas individuales.

## 2. Fuera de alcance (no construir)

- El agente de visión artificial (YOLO, RTSP…).
- El panel de analítica para gimnasios.
- Login o registro de usuarios finales.
- Pagos.
- Notificaciones push.

## 3. Stack

- **Next.js** (App Router) + **TypeScript** estricto + **Tailwind** + **shadcn/ui**.
- **Supabase**:
  - Postgres con **PostGIS** para la búsqueda geográfica.
  - **Realtime** para empujar las actualizaciones al cliente.
  - **Storage** para las imágenes de referencia de las cámaras.
  - **Auth** solo para el editor interno.
- **MapLibre GL JS**. Las teselas vienen de un proveedor con plan gratuito (MapTiler o Stadia), con la clave en una variable de entorno. No uses directamente los servidores de tile.openstreetmap.org: su política de uso no lo permite.
- **next-intl** para los idiomas **español (por defecto), inglés y ruso**. No escribas ningún texto de interfaz directamente en el código.
- **Recharts** para el histórico.
- **Vitest** para los tests unitarios. **Playwright** para un test de humo del flujo principal.
- Despliegue en **Vercel, plan Hobby (gratuito)**, y Supabase en su plan gratuito. Ver la sección 6.1: **es un requisito obligatorio, no una opción**.
- **NO uses Vercel Cron para el simulador.** En Hobby solo se puede ejecutar una vez al día, y un cron de 5 minutos hace fallar el despliegue. El latido de 5 minutos lo da **Supabase pg_cron + pg_net** (ver 6.1).

## 4. Arquitectura de datos y conectores (lo más importante)

### 4.1 Modelo (migraciones SQL versionadas)

- `gyms`: id, slug, name, address, city, district, `location geography(Point)`, timezone, `is_active`, created_at.
- `cameras`: id, gym_id, name, `reference_image_path` (imagen del encuadre en Storage), width, height.
- `zones`:
  - id, gym_id, `camera_id` (**obligatorio y único por zona**), name, sort_order.
  - `polygon jsonb`: puntos **normalizados entre 0 y 1** respecto a la imagen.
  - `capacity int` (aforo de la zona).
  - `correction_factor numeric default 1.0`: compensa la parte de la zona que la cámara no ve.
  - `threshold_yellow int default 31`, `threshold_red int default 70`.
- `data_sources`: id, gym_id, `type` ('simulated' | 'camera_agent' | futuros), `api_key_hash`, `capabilities jsonb`, last_seen_at.
- `zone_readings` (serie temporal):
  - id, zone_id, `ts timestamptz`.
  - `people_count numeric` (el valor crudo que envía la fuente).
  - `occupancy_pct numeric` (calculado en el servidor).
  - `level` ('green' | 'yellow' | 'red').
  - source_id, `confidence numeric null`.
  - Índice por (zone_id, ts desc).
- Una vista o función con la **última lectura de cada zona** y el **nivel general de cada gimnasio**.
- RLS:
  - Lectura pública de gimnasios activos, zonas (sin datos internos de configuración) y lecturas.
  - Escritura solo con la service role o con un usuario administrador.

### 4.2 Contrato de ingesta (el mismo para todas las fuentes)

`POST /api/ingest`, autenticado con la API key de la fuente (cabecera `Authorization: Bearer`).

```json
{
  "source_id": "uuid",
  "readings": [
    { "zone_id": "uuid", "ts": "ISO-8601", "people_count": 12, "confidence": 0.9 }
  ]
}
```

- Valida el cuerpo con **zod**.
- Rechaza zonas que no pertenezcan al gimnasio de la fuente.
- Haz idempotente la combinación (zone_id, ts).
- El servidor calcula `occupancy_pct` y `level`. **Las fuentes nunca envían el color.**
- El futuro agente de cámaras usará exactamente este endpoint. Documéntalo en `docs/ingest.md`.

### 4.3 Interfaz de conector

Crea `lib/connectors/` con una interfaz `Connector`: `id`, `type`, `capabilities`, `collect(): Promise<Reading[]>`.

- Implementa **solo** `SimulatedConnector`. Debe pasar por el mismo camino de ingesta que usará el conector real; no puede escribir directamente en la base de datos saltándose la validación.
- El simulador genera curvas realistas para cada zona:
  - Según el día de la semana y la hora: picos de 7–9 h y de 18–21 h, valle a mediodía y casi vacío de noche.
  - Con un perfil distinto por tipo de zona (cardio, peso libre…).
  - Con ruido y deriva suave entre una lectura y la siguiente.
  - Respetando el horario del gimnasio.
- Incluye un script que rellena el **histórico de las últimas 4 semanas**, para que la gráfica de horas punta tenga datos desde el primer momento. Este script se ejecuta en local, no en Vercel.
- **Determinista:** el valor de cada lectura sale de una función pura `simulate(zoneId, slotTs, seed)`, donde `slotTs` es la marca de tiempo redondeada al bloque de 5 minutos. Si se genera dos veces el mismo bloque, da el mismo valor.

### 4.4 Lógica de nivel (función pura, con tests)

- `occupancy_pct = min(100, people_count × correction_factor / capacity × 100)`.
- **Valor que se muestra:** la media de las lecturas de la última ventana de 5 minutos.
- **Niveles por defecto:**
  - verde: 0–30 %
  - amarillo: 31–69 %
  - rojo: 70–100 %
  - Configurables por zona.
- **Histéresis de 3 puntos.** Para subir de nivel basta con superar el umbral. Para bajar, hay que quedar por debajo del umbral menos 3 puntos. Así se evita que el color parpadee de una actualización a otra.
- **Nivel general del gimnasio:** media de las zonas ponderada por su aforo, con los mismos umbrales. **No se muestra ningún número total de personas.**
- **Dato caducado:** si la última lectura tiene más de 15 minutos, la zona se pinta en **gris** con el texto "Sin datos recientes". Si todas las zonas están caducadas, el gimnasio también.

### 4.5 Cómo se mantienen frescos los datos (latido + catch-up)

Hay dos mecanismos que se complementan. **Ninguno usa Vercel Cron.**

1. **Latido (principal):** pg_cron en Supabase llama cada 5 minutos a `/api/simulate`. El detalle está en la sección 6.1. Así hay datos aunque nadie abra la app.
2. **Catch-up al leer (red de seguridad):**
   - Cada vez que el servidor sirve los datos de un gimnasio, comprueba el `ts` de la última lectura.
   - Si faltan bloques de 5 minutos ya vencidos, el simulador los genera en ese momento, con un máximo de los últimos 60 minutos, y los envía por la misma función de ingesta.
   - Todo es idempotente con un upsert sobre (zone_id, ts) y una protección para no lanzar dos generaciones a la vez. Como el simulador es determinista, el latido y el catch-up producen exactamente los mismos valores aunque coincidan.
   - Así la demo nunca se ve muerta, aunque pg_cron falle o el proyecto venga de estar pausado.
3. En el cliente, cuando la cuenta atrás llega a 0, se vuelve a pedir el dato. Supabase Realtime propaga la actualización a las demás pestañas abiertas.
4. Si hay huecos en el histórico, la gráfica de horas punta calcula sus medias con los datos disponibles y no falla.

## 5. Pantallas

Sigue el estilo visual de las capturas:
- Fondo claro, tarjetas blancas redondeadas con borde suave.
- Acento verde.
- Badges y bloques amarillo y rojo para los niveles.
- Reloj y cifras en fuente monoespaciada.
- Cabecera "SEARCH GYM / CARTAGENA".

Los colores del semáforo tienen que leerse bien de día y no pueden ser la única pista: acompaña cada color con un icono o texto, por accesibilidad.

### 5.1 Inicio / búsqueda

- Cabecera con un indicador "en vivo", la fecha y un reloj que avanza cada segundo (como en la captura).
- Buscador por nombre, barrio o ciudad, con autocompletado.
- **Mapa** con los gimnasios activos:
  - Cada marcador lleva el color de su nivel general.
  - Botón "Cerca de mí" con geolocalización, y búsqueda por radio con PostGIS (`ST_DWithin`).
- **Lista** debajo del mapa (o alternable con él), con nombre, barrio, distancia y la pastilla de nivel general.
- Solo aparecen los gimnasios **que tienen datos**.

### 5.2 Ficha del gimnasio

Es la captura 1, con estos cambios:
- Badge "Gimnasio activo · Ciudad", el barrio, el nombre y la dirección con un enlace "Cómo llegar" que abre Google Maps.
- Bloque "Frecuencia de datos: cada 5 minutos", con la **cuenta atrás hasta la próxima actualización**.
  - La cuenta se calcula a partir del `ts` de la última lectura, no de un temporizador en el cliente.
  - El enlace "Actualizar ya" solo vuelve a pedir los datos; **no fuerza que se generen nuevos**.
- Botón "Cambiar gimnasio (N)", que abre un selector rápido.
- **Sustituye** "84 socios presentes / 140 aforo máximo" por:
  - "Ocupación general: 60 %"
  - Bloque grande con el color del nivel: "Ocupación moderada"
  - Leyenda: Verde 0–30 %, Amarillo 31–69 %, Rojo 70–100 %
  - Texto "Datos estimados · actualizados hace X min". Nunca digas "en tiempo real" ni "auditado".
- Botón de favorito (corazón). Los favoritos se guardan en `localStorage`, envuelto en try/catch.

### 5.3 Zonas de entrenamiento (capturas 2 y 3)

- Título "Zonas de entrenamiento", con el subtítulo "Nivel de ocupación estimado por zona".
- Una tarjeta por zona con:
  - "SECTOR 0N" y el nombre de la zona.
  - Badge "67 % ocupado" con el color de su nivel.
  - **Barra de progreso** con el % de ocupación respecto al aforo de la zona.
  - Bloque con el nivel: "Ocupación baja (0–30 %)", "Ocupación moderada (31–69 %)" o "Alta ocupación (70–100 %)".
- **Elimina** "Máquinas ocupadas X de Y" y "N máquinas libres": el sistema no mide máquinas.
- Las tarjetas se actualizan solas vía Supabase Realtime, con una transición suave de la barra y el color.

### 5.4 Horas punta

- Gráfica de barras con la ocupación media por hora, para el gimnasio y para cada zona (selector).
- Selector de día de la semana, con el día de hoy marcado por defecto y la hora actual resaltada.
- Una frase: "Suele estar más tranquilo entre las X y las Y".

### 5.5 Editor interno de zonas (`/admin`)

Protegido con Supabase Auth, solo para usuarios con rol admin. **No es un panel para gimnasios.**

- CRUD de gimnasios, con el punto en un mapa.
- CRUD de cámaras, subiendo una imagen de referencia del encuadre. Avisa de que conviene usar una imagen **sin personas**.
- **Editor de polígonos sobre la imagen:**
  - Clic para añadir puntos, arrastrar para moverlos y doble clic para cerrar el polígono.
  - Varios polígonos por cámara, cada uno con su nombre y color.
- Por cada zona: cámara (obligatoria), aforo, factor de corrección y umbrales.
- Validación: **una zona no puede estar en dos cámaras**. Avisa si dos polígonos de la misma cámara se solapan.
- Por gimnasio: crear una fuente de datos y mostrar su API key **una sola vez**.

## 6. Requisitos no funcionales

- Mobile-first, probado a 360 px de ancho. Lighthouse móvil ≥ 90 en rendimiento y accesibilidad en la ficha del gimnasio.
- **i18n completo en es/en/ru**:
  - Selector de idioma en la cabecera.
  - Fechas y números con el formato de cada idioma.
  - Revisa que los textos en ruso, que son más largos, no rompan las tarjetas.
- Estados de carga con skeletons, estado vacío, errores y el estado de "dato caducado".
- Ninguna imagen de cámara es pública: la Storage es privada y solo accesible para administradores.
- `.env.example` documentado. Ningún secreto en el repositorio.

### 6.1 Despliegue en Vercel (requisito obligatorio)

El objetivo principal del MVP es que esté **desplegado en Vercel y funcionando solo**: datos que se renuevan cada 5 minutos sin que nadie haga nada.

- **El latido de 5 minutos:**
  - Una tarea `pg_cron` en Supabase (`*/5 * * * *`) llama con `pg_net` a `POST https://<dominio-vercel>/api/simulate`.
  - Esa ruta está protegida con la cabecera `x-cron-secret`, y el secreto vive en las variables de entorno de Vercel y en Supabase Vault.
  - `/api/simulate` ejecuta el `SimulatedConnector` y entrega las lecturas **por el mismo camino de validación y cálculo que `/api/ingest`**: se extrae ese camino a una función compartida.
  - El SQL que crea la tarea va en una migración, con la URL y el secreto leídos de Vault. Nada de valores escritos a mano.
- **Autocuración:** es el catch-up al leer descrito en la sección 4.5. Solo actúa si `SIMULATOR_ENABLED=true`.
- **Funciones compatibles con el runtime de Vercel:** cada ejecución tiene que acabar en menos de 10 segundos. Nada de procesos en segundo plano, sistema de archivos persistente ni websockets propios: el tiempo real va por Supabase Realtime.
- **Migraciones** con la CLI de Supabase (`supabase/migrations`), con extensiones `postgis`, `pg_cron` y `pg_net` activadas por migración.
- **El script de relleno del histórico** se lanza una vez en local (`pnpm seed:history`) contra el proyecto de Supabase. No es parte del build.
- El build de Vercel (`next build`) **no puede depender de la base de datos**. Si una página necesita datos, que sea dinámica o use ISR, pero que el build nunca falle por la base de datos.
- **Build limpio:** `next build` sin errores de tipos ni de lint. Nada de dependencias nativas que no compilen en Vercel (`canvas` o similares).
- **Realtime** se activa en la tabla `zone_readings` desde una migración, no a mano.
- **Pausa del plan gratuito de Supabase:** Supabase pausa los proyectos gratuitos con poca actividad en la base de datos durante 7 días.
  - Añade un único Vercel Cron **diario** (permitido en Hobby) a `/api/keepalive`, protegido con `CRON_SECRET`, que haga una consulta ligera. Añade también un workflow diario de GitHub Actions a la misma ruta, como respaldo.
  - Documenta en el README que esto reduce el riesgo pero no lo garantiza, y que para enseñarlo a un cliente real lo seguro es el plan Pro de Supabase.
- **Variables de entorno** en `.env.example` y en el README, separadas en públicas (`NEXT_PUBLIC_*`) y secretas:
  - Supabase: URL, anon key, service role. **La service role nunca llega al cliente.**
  - Clave de las teselas del mapa.
  - `CRON_SECRET`, `SIMULATOR_SEED`, `SIMULATOR_ENABLED`.
- **CI con GitHub Actions** en cada push: typecheck, lint, Vitest y build.
- **README → sección "Desplegar en 15 minutos":**
  1. Crear el proyecto en Supabase.
  2. Pasar las migraciones con `supabase db push`.
  3. Meter los secretos en Vault.
  4. Importar el repositorio en Vercel.
  5. Rellenar las variables de entorno (lista exacta).
  6. Desplegar.
  7. Lanzar `seed:history`.
  8. Comprobar con un checklist.
- Además, una ruta `/api/health` que devuelve el estado de la base de datos, la hora de la última lectura, si el simulador está al día y la versión del despliegue. Sirve para verificar el despliegue.
- **Al terminar:** despliega, abre la URL de producción y comprueba los criterios de la sección 9 **en producción**. Informa de la URL y del resultado de cada criterio.

## 7. Datos semilla

- **5 gimnasios ficticios** (nombres inventados, **ninguna marca real**) en Cartagena y Murcia, con coordenadas reales de barrios plausibles.
- De 4 a 6 zonas por gimnasio, por ejemplo: Pecho y espalda, Pierna, Brazos, Abdomen y cardio, Peso libre, Funcional.
- Entre 1 y 3 cámaras por gimnasio, con imágenes de marcador de posición y polígonos de ejemplo.

## 8. Orden de trabajo

Al terminar cada fase, para y resume lo hecho.

0. **Despliega primero un esqueleto en Vercel** (Next.js + i18n + conexión a Supabase + `/api/health`) y confirma que funciona en la URL pública antes de seguir. A partir de aquí, cada fase termina **desplegada y comprobada en Vercel**, no solo en local.
1. Esquema, migraciones, RLS, semillas, y la lógica de nivel con sus tests.
2. Endpoint de ingesta, interfaz de conector, conector simulado determinista, latido con pg_cron + pg_net, catch-up al leer y relleno del histórico.
3. Ficha del gimnasio y tarjetas de zonas con Realtime.
4. Búsqueda, mapa y lista.
5. Horas punta.
6. Editor `/admin` de polígonos.
7. i18n es/en/ru completo, accesibilidad, test e2e de humo y README con el despliegue.

## 9. Criterios de aceptación

- **La app está desplegada en Vercel (plan Hobby) y, sin que nadie toque nada, las lecturas se renuevan cada 5 minutos durante al menos 24 horas seguidas.** Se comprueba con `/api/health`.
- Un despliegue desde cero siguiendo solo el README funciona a la primera.
- En la URL de producción, las tarjetas cambian solas cada 5 minutos con la página abierta, y la cuenta atrás cuadra con el momento de la siguiente lectura.
- Si alguien abre la app después de horas sin uso, ve datos actuales nada más cargar, gracias al catch-up, **incluso con la tarea de pg_cron desactivada**.
- Con la variable `SIMULATOR_ENABLED=false`, a los 15 minutos todo pasa a gris con "Sin datos recientes".
- Un `curl` al endpoint `/api/ingest` con una API key válida actualiza la zona en la app; con una key de otro gimnasio, devuelve 403.
- Sustituir el conector simulado por otro que cumpla el contrato no requiere cambios en el frontend.
- No aparece en ninguna parte un total de personas del gimnasio ni un recuento de máquinas.
- La app funciona entera en los tres idiomas.

Si algo de este documento choca con las capturas, **manda este documento**. Si encuentras una ambigüedad que bloquee el trabajo, pregunta antes de inventar.
