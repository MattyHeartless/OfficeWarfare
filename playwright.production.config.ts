import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests/production', outputDir: './test-results-production', workers: 1,
  reporter: [['list'], ['json', { outputFile: 'test-results-production/report.json' }]],
  use: { baseURL: 'http://127.0.0.1:4173', viewport: { width: 1440, height: 900 } },
  webServer: { command: 'pnpm --filter @office/client preview --host 127.0.0.1', url: 'http://127.0.0.1:4173', reuseExistingServer: false },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }]
});
