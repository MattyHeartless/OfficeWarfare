import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests/multiplayer', outputDir: './test-results-multiplayer', timeout: 180000, workers: 1,
  reporter: [['list'], ['json', { outputFile: 'test-results-multiplayer/report.json' }]],
  use: { baseURL: 'http://127.0.0.1:5180', viewport: { width: 800, height: 720 }, screenshot: 'only-on-failure', trace: 'off' },
  webServer: { command: 'pnpm --filter @office/client dev --host 127.0.0.1 --port 5180', url: 'http://127.0.0.1:5180', env: { VITE_GAME_SERVER_URL: 'ws://127.0.0.1:2570' }, reuseExistingServer: false },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }]
});
