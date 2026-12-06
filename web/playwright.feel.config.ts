// Manual tooling (not part of `npm run e2e` / CI): "how the app feels" – start, window resize/fullscreen, cockpit,
// module switch and scroll on the seeded Dev-Preview build, CPU slowed through CDP, see e2e/perf/feel.spec.ts.
// Usage: `npm run measure:feel` (env FEEL_RUNS, FEEL_RATE, FEEL_LABEL, FEEL_PROFILE, FEEL_TRACE, FEEL_RENDERS).
import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

// FEEL_BASE_URL: another preview (e.g. an unminified build for FEEL_PROFILE on :4175); no web server is started then.
const baseURL = process.env.FEEL_BASE_URL ?? 'http://localhost:4174';
const executablePath =
  process.env.PW_CHROMIUM_PATH ??
  (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);

export default defineConfig({
  testDir: './e2e/perf',
  testMatch: ['feel.spec.ts'],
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
  webServer: process.env.FEEL_BASE_URL
    ? []
    : [
        {
          // The Dev-Preview flavour (test-data tooling), as in playwright.click.config.ts.
          command: 'npm run build:e2e-seed && npm run preview:e2e-seed',
          url: 'http://localhost:4174',
          reuseExistingServer: true,
          timeout: 300_000,
        },
      ],
});
