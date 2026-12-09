import { chromium, expect } from '@playwright/test';

const baseUrl = process.argv[2] ?? 'http://127.0.0.1:5173';
const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];
const sockets = [];
const pages = [];
const snapshot = (page) => page.evaluate(() => window.__officeDebug?.snapshot());

try {
  for (const name of ['Tunel Ana', 'Tunel Bruno']) {
    const context = await browser.newContext({ viewport: { width: 1200, height: 850 } });
    const page = await context.newPage();
    pages.push(page);
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('websocket', (socket) => sockets.push(socket.url()));
    await page.goto(baseUrl + '/?map=corporate-floor-practice&renderer=webgl2');
    await expect(page.getByRole('button', { name: 'Entrar a la oficina' })).toBeEnabled({ timeout: 45000 });
    await page.getByRole('button', { name: 'Recorrer en grupo' }).click();
    await page.getByLabel('Tu nombre').fill(name);
    await page.getByRole('button', { name: 'Conectar a una sala' }).click();
    await expect(page.getByRole('button', { name: 'Entrar a la sala' })).toBeEnabled({ timeout: 30000 });
  }
  const [first, second] = pages;
  await expect.poll(async () => (await snapshot(first))?.network.players.length).toBe(2);
  const ownId = (await snapshot(first)).network.sessionId;
  expect((await snapshot(first)).network.roomId).toBe((await snapshot(second)).network.roomId);
  await first.getByRole('button', { name: 'Entrar a la sala' }).click();
  await expect.poll(async () => (await snapshot(first))?.locked).toBe(true);
  const initial = (await snapshot(first)).state.position.z;
  await first.keyboard.down('w');
  try {
    await expect.poll(async () =>
      (await snapshot(second)).network.authoritative.players.find((player) => player.id === ownId).state.position.z,
    { timeout: 15000 }).toBeGreaterThan(initial + 0.5);
  } finally {
    await first.keyboard.up('w');
  }
  await first.keyboard.press('Escape');
  await first.reload();
  await expect.poll(async () => (await snapshot(first))?.network.phase, { timeout: 30000 }).toBe('connected');
  expect((await snapshot(first)).network.sessionId).toBe(ownId);
  const roomSockets = sockets.filter((url) => new URL(url).pathname.startsWith('/game/'));
  expect(roomSockets.length).toBeGreaterThanOrEqual(3);
  for (const url of roomSockets) {
    const socket = new URL(url);
    const base = new URL(baseUrl);
    expect(socket.host).toBe(base.host);
    expect(socket.protocol).toBe(base.protocol === 'https:' ? 'wss:' : 'ws:');
  }
  expect(errors).toEqual([]);
  console.log('Dos clientes en la misma sala, movimiento oficial y reconexión por el mismo túnel comprobados.');
} finally {
  for (const page of pages) {
    if (!page.isClosed()) {
      const leave = page.getByRole('button', { name: 'Salir de la sala' });
      if (await leave.isVisible()) await leave.click();
    }
  }
  await browser.close();
}
