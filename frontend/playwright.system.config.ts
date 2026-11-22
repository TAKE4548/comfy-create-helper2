import { defineConfig, devices } from '@playwright/test';
import { DESKTOP } from './e2e/support/viewports';

/**
 * Playwright configuration for lane B (real browser <-> real backend <-> temporary SQLite).
 * Run only through scripts/run_e2e_system.py, which starts the isolated backend and passes
 * SYSTEM_BASE_URL. There is no webServer entry on purpose.
 */
export default defineConfig({
  testDir: './e2e/system',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: true,
  timeout: 60_000,
  reporter: 'list',
  use: {
    baseURL: process.env.SYSTEM_BASE_URL ?? 'http://127.0.0.1:8010',
    trace: 'off',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: DESKTOP },
    },
  ],
});
