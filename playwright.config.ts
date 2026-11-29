import { defineConfig, devices } from "@playwright/test";

/**
 * Smoke test of the main flow.
 *   pnpm test:e2e                                    # builds nothing; starts `pnpm start` on :3100
 *   E2E_BASE_URL=https://<app>.vercel.app pnpm test:e2e   # against a deployment
 * Set CHROMIUM_PATH to use a system Chromium instead of `playwright install`.
 */
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3100";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : undefined,
  },
  // Spanish browser: the app detects the locale from Accept-Language.
  projects: [{ name: "mobile-chromium", use: { ...devices["Pixel 5"], viewport: { width: 360, height: 780 }, locale: "es-ES" } }],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: "pnpm start -p 3100", url: "http://localhost:3100/api/health", reuseExistingServer: true, timeout: 60_000 },
});
