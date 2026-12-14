// Manual tooling (not part of `npm run e2e` / CI): layout shift while a page loads, phone 412×915 and desktop
// 1440×900, on the seeded Dev-Preview build, see e2e/perf/shift.spec.ts.
// Usage: `npm run measure:shift` (env SHIFT_PAGES, SHIFT_RUNS, SHIFT_RATE, SHIFT_SETTLE, SHIFT_KINDS, SHIFT_LABEL,
// SHIFT_OUT; see the spec).
import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

// SHIFT_BASE_URL: another preview (e.g. the build of the base commit for a before/after); no web server is started then.
const baseURL = process.env.SHIFT_BASE_URL ?? 'http://localhost:4174';
const executablePath =
  process.env.PW_CHROMIUM_PATH ??
  (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);

export default defineConfig({
  testDir: './e2e/perf',
  testMatch: ['shift.spec.ts'],
  // One page at a time: two pages side by side would measure each other.
  workers: 1,
  timeout: 3_600_000,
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
  webServer: process.env.SHIFT_BASE_URL
    ? []
    : [
        {
          // The Dev-Preview flavour (test-data tooling), as in playwright.feel.config.ts.
          command: 'npm run build:e2e-seed && npm run preview:e2e-seed',
          url: 'http://localhost:4174',
          reuseExistingServer: true,
          timeout: 300_000,
        },
      ],
});
