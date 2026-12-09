import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests/ffa', timeout: 120000, workers: 1,
  outputDir: 'test-results-ffa/artifacts',
  reporter: [['list'], ['json', { outputFile: 'test-results-ffa/report.json' }]],
  use: { baseURL: 'http://127.0.0.1:5181', viewport: { width: 1440, height: 900 }, screenshot: 'only-on-failure', trace: 'retain-on-failure',
    ...(process.env['PW_CHROME'] === '1' ? { channel: 'chrome' } : {}) },
  webServer: [
    { command: 'pnpm --filter @office/game-server build && pnpm --filter @office/game-server start', url: 'http://127.0.0.1:2569', env: { PORT: '2569', HOST: '127.0.0.1', CLIENT_ORIGINS: 'http://127.0.0.1:5181' }, timeout: 30000 },
    { command: 'pnpm --filter @office/client dev --port 5181 --host 127.0.0.1 --bypass-lock', url: 'http://127.0.0.1:5181', env: { VITE_GAME_SERVER_URL: 'ws://127.0.0.1:2569' }, timeout: 30000 }
  ]
});
