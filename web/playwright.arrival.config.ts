// Manual tooling (not part of `npm run e2e` / CI): frame series of a page arrival per "Seitenwechsel" variant on the
// seeded Dev-Preview build, see e2e/perf/arrival-frames.spec.ts. Usage: `npx playwright test -c playwright.arrival.config.ts`.
import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

// FEEL_BASE_URL: a server of a seeded build that is already running; no web server is started then.
const baseURL = process.env.FEEL_BASE_URL ?? 'http://localhost:4174';
const executablePath =
  process.env.PW_CHROMIUM_PATH ??
  (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);

export default defineConfig({
  testDir: './e2e/perf',
  testMatch: ['arrival-frames.spec.ts'],
  workers: 1,
  timeout: 1_800_000,
  expect: { timeout: 30_000 },
  reporter: 'list',
  use: {
    actionTimeout: 15_000,
    ...devices['Desktop Chrome'],
    locale: 'de-DE',
    colorScheme: 'dark',
    baseURL,
    serviceWorkers: 'block',
    launchOptions: { executablePath },
  },
  webServer: process.env.FEEL_BASE_URL
    ? []
    : [
        {
          command: 'npm run build:e2e-seed && npm run preview:e2e-seed',
          url: 'http://localhost:4174',
          reuseExistingServer: true,
          timeout: 300_000,
        },
      ],
});
