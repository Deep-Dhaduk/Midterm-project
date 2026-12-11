import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './e2e',
  timeout: 45000,
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:3101', channel: 'chrome', headless: true, screenshot: 'only-on-failure' },
  webServer: {
    command: 'node src/server.js',
    url: 'http://127.0.0.1:3101/healthz',
    reuseExistingServer: false,
    env: { HOST: '127.0.0.1', PORT: '3101', AGENT_MODE: 'demo', DATA_DIR: './test-results/browser-data', DASHBOARD_TOKEN: 'browser-test-token-only-123456789' }
  }
});
