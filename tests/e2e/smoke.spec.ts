import { expect, test } from "@playwright/test";

const FORBIDDEN = /socios presentes|aforo máximo|máquinas|members present|machines occupied|en tiempo real|auditad/i;

test("health endpoint reports a working deployment", async ({ request }) => {
  const res = await request.get("/api/health");
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  expect(body.database.ok).toBe(true);
  expect(body.last_reading_at).not.toBeNull();
});

test("search → gym page → zones, levels and peak hours (es)", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Encuentra un gimnasio");
  await expect(page.locator("#list-title")).toBeVisible();
  const listItems = page.locator("ul.grid li");
  await expect(listItems.first()).toBeVisible();

  // Autocomplete suggests a gym and navigates to it.
  const search = page.getByRole("combobox", { name: "Buscar gimnasio" });
  await search.fill("ensanche");
  await page.getByRole("option", { name: /Faro Azul Fitness/ }).click();
  await expect(page).toHaveURL(/\/gym\/faro-azul-ensanche$/);

  // Gym card.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Faro Azul Fitness");
  await expect(page.getByText("Frecuencia de datos: cada 5 minutos")).toBeVisible();
  await expect(page.getByText(/Ocupación general: /)).toBeVisible();
  await expect(page.getByText(/^Datos estimados · /)).toBeVisible();
  await expect(page.getByRole("link", { name: /Cómo llegar/ })).toHaveAttribute("href", /google\.com\/maps/);
  await expect(page.locator("[aria-live] .font-mono")).toHaveText(/^\d:\d\d$|Actualizando|—/);

  // Zone cards: sector label, progress bar and a level text (never colour alone).
  const zones = page.locator("article");
  await expect(zones).toHaveCount(5);
  for (const zone of await zones.all()) {
    await expect(zone.getByText(/^Sector 0\d$/i)).toBeVisible();
    await expect(zone.getByRole("progressbar")).toBeVisible();
    await expect(zone.getByText(/Ocupación (baja|moderada)|Alta ocupación|Sin datos recientes/)).toBeVisible();
  }

  // Peak hours.
  const peak = page.locator("section[aria-labelledby=peak-title]");
  await peak.scrollIntoViewIfNeeded();
  await peak.getByRole("radio", { name: /lunes/i }).click();
  await expect(peak.getByText(/Suele estar más tranquilo entre las \d\d:00 y las \d\d:00\./)).toBeVisible();

  // No people totals, no machine counts, no "real time" claims.
  expect(await page.locator("body").innerText()).not.toMatch(FORBIDDEN);

  // Favourite persists in localStorage.
  await page.getByRole("button", { name: /Añadir Faro Azul Fitness a favoritos/ }).click();
  await page.reload();
  await expect(page.getByRole("button", { name: /Quitar Faro Azul Fitness de favoritos/ })).toBeVisible();
});

test("the gym page works in English and Russian", async ({ page }) => {
  await page.goto("/gym/muralla-training-casco");
  await page.getByRole("combobox", { name: "Idioma" }).selectOption("en");
  await expect(page).toHaveURL(/\/en\/gym\/muralla-training-casco$/);
  await expect(page.getByRole("heading", { name: "Training areas" })).toBeVisible();
  await expect(page.getByText("Data frequency: every 5 minutes")).toBeVisible();

  await page.getByRole("combobox", { name: "Language" }).selectOption("ru");
  await expect(page).toHaveURL(/\/ru\/gym\/muralla-training-casco$/);
  await expect(page.getByRole("heading", { name: "Тренировочные зоны" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "ru");
  // Long Russian strings must not cause horizontal scrolling at 360 px.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("unknown pages are localised 404s and /admin requires login", async ({ page }) => {
  const res = await page.goto("/en/does-not-exist");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login$/);
});

test("admin can sign in (only when ADMIN_TEST_* is set)", async ({ page }) => {
  const email = process.env.ADMIN_TEST_EMAIL;
  const password = process.env.ADMIN_TEST_PASSWORD;
  test.skip(!email || !password, "ADMIN_TEST_EMAIL / ADMIN_TEST_PASSWORD not set");
  await page.goto("/admin/login");
  await page.getByLabel("Correo electrónico").fill(email!);
  await page.getByLabel("Contraseña").fill(password!);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("heading", { name: "Gimnasios" })).toBeVisible();
});
