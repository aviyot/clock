import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4317';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL,
    timezoneId: 'UTC',
  },
  webServer: {
    command: 'npm run serve -- --listen tcp://127.0.0.1:4317 --no-port-switching --no-clipboard',
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
