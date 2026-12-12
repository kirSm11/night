import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 90000,
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:4173/night/",
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    deviceScaleFactor: 1,
    launchOptions: process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH, args: ["--no-sandbox"] }
      : {},
    trace: { mode: "retain-on-failure", screenshots: false, snapshots: true },
  },
  webServer: {
    command: "npm run build -- --mode test && node scripts/serve-dist.js",
    url: "http://127.0.0.1:4173/night/",
    reuseExistingServer: false,
    timeout: 60000,
  },
});
