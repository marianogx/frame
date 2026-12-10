import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  timeout: 120_000,
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:8878', headless: true },
  webServer: {
    command: 'npm run preview -- --port 8878 --strictPort',
    url: 'http://127.0.0.1:8878',
    reuseExistingServer: false,
  },
});
