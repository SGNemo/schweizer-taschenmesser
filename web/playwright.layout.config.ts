// Manual tooling (not part of `npm run e2e` / CI): how the overview's card layout gets final after a window resize
// (timeline, timing and per-card cost) on the seeded Dev-Preview build, see e2e/perf/layout-first.spec.ts.
// Usage: `npm run measure:layout` (env LF_RATE, LF_RUNS, LF_ONLY, LF_OUT, LF_LABEL, LF_PROFILE, LF_MAPS, LF_FILM, LF_KNOCK,
// LF_LATE, LF_CAP, LF_TRANS; see the spec).
import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

// LF_BASE_URL: another preview (e.g. the unminified build for LF_PROFILE on :4175); no web server is started then.
const baseURL = process.env.LF_BASE_URL ?? 'http://localhost:4174';
const executablePath =
  process.env.PW_CHROMIUM_PATH ??
  (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);

export default defineConfig({
  testDir: './e2e/perf',
  testMatch: ['layout-first.spec.ts'],
  // One page at a time: two throttled pages side by side would measure each other.
  workers: 1,
  timeout: 21_600_000,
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
  webServer: process.env.LF_BASE_URL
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
