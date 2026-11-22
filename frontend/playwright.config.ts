import { defineConfig, devices } from '@playwright/test';
import { DESKTOP } from './e2e/support/viewports';

/**
 * Playwright E2E configuration for Prompt Surgeon frontend.
 * Collection settings for lane A (physical behavior). `prod/` (production bundle) and
 * `system/` (lane B) are out of scope.
 */
export default defineConfig({
  testDir: './e2e',
  testIgnore: ['**/prod/**', '**/system/**'],
  timeout: 10000,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: DESKTOP },
    },
  ],
});
