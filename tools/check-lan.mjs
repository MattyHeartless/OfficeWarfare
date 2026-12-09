import { chromium, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const url = process.env.LAN_URL;
if (!url) throw new Error('Define LAN_URL con la dirección que imprime pnpm dev:lan.');
const browser = await chromium.launch();
const contexts = [];
const result = { url, recordedAt: new Date().toISOString(), scope: 'Dos contextos del mismo PC acceden por su IP de red; acceso desde otro equipo pendiente de prueba humana.', clients: [] };
try {
  for (const name of ['Prueba red A', 'Prueba red B']) {
    const context = await browser.newContext({ viewport: { width: 1000, height: 760 } }); contexts.push(context);
    const page = await context.newPage(), sockets = [], errors = [];
    page.on('websocket', socket => sockets.push(new URL(socket.url()).origin));
    page.on('pageerror', error => errors.push(error.message));
    const response = await page.goto(`${url}/?renderer=webgl2`); expect(response?.status()).toBe(200);
    await expect(page.getByRole('button', { name: /Entrar a la oficina/ })).toBeEnabled({ timeout: 30000 });
    await page.getByLabel('Resolución de la vista').fill('0.5'); await page.getByLabel('Sombras', { exact: true }).uncheck();
    await page.getByRole('button', { name: 'Recorrer en grupo' }).click(); await page.getByLabel('Tu nombre').fill(name);
    await page.getByRole('button', { name: 'Conectar a una sala' }).click();
    await expect(page.getByRole('button', { name: 'Entrar a la sala' })).toBeEnabled({ timeout: 20000 });
    result.clients.push({ page, sockets, errors });
  }
  // Puede haber personas probando la sala mientras se ejecuta esta comprobación.
  for (const client of result.clients) await expect(client.page.getByTestId('player-count')).toHaveText(/[2-8]\/8/);
  const first = result.clients[0].page;
  await first.getByRole('button', { name: 'Entrar a la sala' }).click();
  await expect.poll(() => first.evaluate(() => document.pointerLockElement?.tagName)).toBe('CANVAS');
  await expect(first.getByTestId('ammo')).toHaveText('12 / 60');
  result.clients = await Promise.all(result.clients.map(async ({ page, sockets, errors }) => {
    expect(errors).toEqual([]);
    const data = await page.evaluate(() => { const s = window.__officeDebug.snapshot(); return { mapId: s.map.id, phase: s.network.phase, room: s.network.roomId, players: s.network.players.length, backend: s.backend, combat: s.combat, muzzleForward: s.weapon.muzzleForward }; });
    expect(data.phase).toBe('connected'); expect(data.muzzleForward).toBe(true);
    return { ...data, sockets, errors };
  }));
  expect(result.clients[0].room).toBe(result.clients[1].room);
  const directory = result.clients[0].mapId === 'office-tower' ? 'docs/evidence/office-tower' : 'docs/evidence/phase-3';
  mkdirSync(directory, { recursive: true });
  writeFileSync(`${directory}/lan.json`, JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify({ url, clients: result.clients.length, connected: true, pointerLock: true }));
} finally { for (const context of contexts) await context.close(); await browser.close(); }
