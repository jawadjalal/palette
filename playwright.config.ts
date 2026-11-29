import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.PORT ?? 4173);

export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    ...devices['Desktop Chrome'],
    viewport: { width: 1440, height: 900 },
    // On a box with a system Chromium: CHROMIUM=/usr/bin/chromium npx playwright test
    ...(process.env.CHROMIUM ? { launchOptions: { executablePath: process.env.CHROMIUM } } : {}),
  },
  webServer: { command: `npx vite preview --port ${PORT} --host 127.0.0.1 --strictPort`, url: `http://127.0.0.1:${PORT}`, reuseExistingServer: false, timeout: 60_000 },
});
