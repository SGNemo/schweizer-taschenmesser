import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

/**
 * Multi-device sync tests against the real sync server (../server, in-memory SQLite).
 * They share one server, so they run serially (`workers: 1`).
 */
const executablePath =
  process.env.PW_CHROMIUM_PATH ??
  (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);

export const SYNC_TOKEN = 'e2e-sync-token-0123456789';

export default defineConfig({
  testDir: './e2e/sync',
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // Pull requests: a test that is green only on its retry fails the run (a flaky test hid a perf regression and a
  // broken test until develop). develop, nightly and manual runs keep the retry as a pass; the summary names them.
  failOnFlakyTests: process.env.GITHUB_EVENT_NAME === 'pull_request',
  // CI: annotations plus the retried (flaky) tests in the job summary (e2e/reporters/flaky-summary.ts).
  reporter: process.env.CI ? [['github'], ['./e2e/reporters/flaky-summary.ts']] : 'list',
  timeout: 60_000,
  use: {
    // The app follows the device language; the specs assert German texts.
    locale: 'de-DE',
    baseURL: 'http://localhost:4173',
    trace: 'retain-on-failure',
    serviceWorkers: 'block',
    launchOptions: { executablePath },
  },
  projects: [{ name: 'sync', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'npm run build:e2e && npm run preview',
      url: 'http://localhost:4173',
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      command: 'npm --prefix ../server run start:e2e',
      url: 'http://127.0.0.1:8787/v1/health',
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: { SYNC_TOKEN, PORT: '8787', HOST: '127.0.0.1', DB_PATH: ':memory:', CORS_ORIGINS: '*' },
    },
  ],
});
