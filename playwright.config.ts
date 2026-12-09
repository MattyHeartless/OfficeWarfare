import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests/e2e', timeout: 45000, workers: 1,
  reporter: [['list'], ['json', { outputFile: 'test-results/report.json' }]],
  use: { storageState: { cookies: [], origins: [{ origin: 'http://127.0.0.1:5173', localStorage: [
    { name: 'ow.character-look.v1', value: JSON.stringify({ cabeza: 'queso', torso: 'camisa', piernas: 'vestir', zapatos: 'vestir', accesorio: 'ninguno', colores: {} }) },
    { name: 'ow.player-name.v1', value: 'Prueba' }] }] }, baseURL: 'http://127.0.0.1:5173', viewport: { width: 1440, height: 900 }, screenshot: 'only-on-failure', trace: 'retain-on-failure' },
  webServer: { command: 'pnpm --filter @office/client dev --host 127.0.0.1', url: 'http://127.0.0.1:5173', reuseExistingServer: process.env['PW_REUSE_SERVER'] === '1' },
  projects: [{ name: 'chromium', use: { browserName: 'chromium', ...(process.env['PW_CHROME'] === '1' ? { channel: 'chrome' } : {}), launchOptions: process.env['PW_WEBGPU'] === '1' ? { args: ['--enable-unsafe-webgpu', '--use-angle=d3d11'] } : {} } }]
});
