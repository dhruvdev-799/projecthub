import { defineConfig, devices } from '@playwright/test';

const API_PORT = process.env.E2E_API_PORT || '3299';
const CLIENT_PORT = process.env.E2E_CLIENT_PORT || '3300';

/*
Runs the real API (isolated temporary MongoDB, dev email outbox) and the
React client, then drives Chromium through the main user journeys.
Build the server first: npm --prefix ../server run build
*/
export default defineConfig({
  testDir: './tests',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${CLIENT_PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'node scripts/start-backend.js',
      url: `http://127.0.0.1:${API_PORT}/api/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        E2E_API_PORT: API_PORT,
        E2E_CLIENT_URL: `http://localhost:${CLIENT_PORT}`,
      },
    },
    {
      command: 'npm --prefix ../client start',
      url: `http://localhost:${CLIENT_PORT}`,
      reuseExistingServer: false,
      timeout: 180_000,
      env: {
        PORT: CLIENT_PORT,
        BROWSER: 'none',
        REACT_APP_API_URL: `http://localhost:${API_PORT}/api`,
      },
    },
  ],
});
