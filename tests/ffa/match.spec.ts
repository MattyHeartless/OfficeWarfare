import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';

const snapshot = (page: Page) => page.evaluate(() => window.__officeDebug?.snapshot());
test('dos navegadores cargan otro mapa, juegan, ven resultados y vuelven a la misma sala', async ({ browser }, info) => {
  const context = await browser.newContext(), other = await browser.newContext();
  const a = await context.newPage(), b = await other.newPage(), errors: string[] = [];
  for (const page of [a, b]) {
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => {
      localStorage.setItem('ow.character-look.v1', JSON.stringify({ cabeza: 'queso', torso: 'camisa', piernas: 'vestir', zapatos: 'vestir', accesorio: 'ninguno', colores: {} }));
      localStorage.setItem('ow.player-name.v1', 'Prueba');
    });
  }
  try {
    for (const p of [a, b]) {
      await p.goto('/?map=office-tower&entrada=grupo&renderer=webgl2');
      await p.getByRole('button', { name: 'Entrar a sala' }).click({ timeout: 60000 });
      await expect(p.getByRole('heading', { name: 'Todos contra todos', exact: true })).toBeVisible();
    }
    const room = (await snapshot(a))!.network.roomId;
    await expect.poll(async () => (await snapshot(b))?.network.roomId).toBe(room);
    await expect(b.getByLabel('Duración', { exact: true })).toBeDisabled();
    await a.setViewportSize({ width: 390, height: 844 });
    await a.screenshot({ path: info.outputPath('ffa-lobby-mobile.png') });
    await a.setViewportSize({ width: 1440, height: 900 });
    await a.screenshot({ path: info.outputPath('ffa-lobby.png') });
    await a.getByLabel('Mapa', { exact: true }).selectOption('corporate-floor-practice');
    await a.getByLabel('Duración', { exact: true }).selectOption('180');
    await a.getByLabel('Límite de eliminaciones', { exact: true }).selectOption('10');
    await expect.poll(async () => (await snapshot(a))?.network.lobby?.ffa?.settings).toEqual({ mapId: 'corporate-floor-practice', durationSeconds: 180, eliminationLimit: 10, meleeOnly: false });
    await b.getByRole('button', { name: 'Estoy listo' }).click();
    await a.getByRole('button', { name: 'Iniciar partida' }).click();
    await expect.poll(async () => (await snapshot(a))?.network.lobby?.phase, { timeout: 60000 }).toBe('countdown');
    // Retener el arranque de la página obliga a esperar la reconexión durante la cuenta.
    let resume: () => void = () => { throw new Error('No se preparó la espera de carga.'); };
    const held = new Promise<void>(resolve => { resume = resolve; });
    await b.route('**/src/main.tsx*', async route => { await held; await route.continue(); });
    await b.reload({ waitUntil: 'commit' });
    try { await expect.poll(async () => (await snapshot(a))?.network.lobby?.phase, { intervals: [50, 100] }).toBe('loading'); }
    finally { resume(); }
    for (const p of [a, b]) {
      await expect.poll(async () => (await snapshot(p))?.map.id, { timeout: 60000 }).toBe('corporate-floor-practice');
      await expect.poll(async () => (await snapshot(p))?.network.lobby?.phase, { timeout: 60000 }).toBe('playing');
      expect((await snapshot(p))!.network.roomId).toBe(room);
    }
    await a.getByRole('button', { name: 'Haz clic para jugar' }).click();
    await expect.poll(async () => (await snapshot(a))?.locked).toBe(true);
    await a.keyboard.down('Tab'); await expect(a.getByRole('region', { name: 'Marcador de Todos contra todos' })).toBeVisible(); await a.keyboard.up('Tab');
    await a.keyboard.down('c'); await a.keyboard.down('w');
    await expect.poll(async () => { const s = (await snapshot(a))!; return s.network.authoritative?.players.find(p => p.id === s.network.sessionId)?.state.crouched; }).toBe(true);
    await a.keyboard.up('w'); await a.keyboard.up('c');
    await expect.poll(async () => (await snapshot(a))?.state.crouched).toBe(false);
    await a.screenshot({ path: info.outputPath('ffa-playing.png') });
    await a.keyboard.press('Escape');
    const id = (await snapshot(a))!.network.sessionId;
    await a.reload();
    await expect.poll(async () => (await snapshot(a))?.network.sessionId, { timeout: 60000 }).toBe(id);
    // Una salida real permite comprobar cierre, transferencia del mando y revancha sin modificar el servidor.
    await b.getByRole('button', { name: 'Salir de la partida' }).click();
    await expect(a.getByRole('region', { name: 'Resultados de Todos contra todos' })).toBeVisible({ timeout: 10000 });
    await expect(a.getByText('No hay suficientes participantes para continuar.')).toBeVisible();
    await a.screenshot({ path: info.outputPath('ffa-results.png') });
    await a.getByRole('button', { name: 'Volver a la sala de espera' }).click();
    await expect(a.getByRole('heading', { name: 'Todos contra todos', exact: true })).toBeVisible();
    expect((await snapshot(a))!.network.roomId).toBe(room);
    expect(errors).toEqual([]);
    await a.getByRole('button', { name: 'Salir de la sala' }).click();
  } finally { await context.close(); await other.close(); }
});

test('diez eliminaciones con entradas reales cierran la partida y muestran el ganador a ambos', async ({ browser }, info) => {
  const contexts = [await browser.newContext({ viewport: { width: 1100, height: 760 } }), await browser.newContext({ viewport: { width: 900, height: 700 } })];
  const pages: Page[] = [], errors: string[] = [];
  try {
    for (const [i, context] of contexts.entries()) {
      const p = await context.newPage(); pages.push(p); p.on('pageerror', e => errors.push(e.message));
      await p.addInitScript(name => {
        localStorage.setItem('ow.character-look.v1', JSON.stringify({ cabeza: 'queso', torso: 'camisa', piernas: 'vestir', zapatos: 'vestir', accesorio: 'ninguno', colores: {} }));
        localStorage.setItem('ow.player-name.v1', name);
      }, i === 0 ? 'Ana' : 'Bruno');
      await p.goto('/?map=corporate-floor-practice&entrada=grupo&renderer=webgl2');
      await p.getByRole('button', { name: 'Entrar a sala' }).click({ timeout: 60000 });
      await expect(p.getByRole('heading', { name: 'Todos contra todos', exact: true })).toBeVisible();
    }
    const a = pages[0]!, b = pages[1]!;
    await a.getByLabel('Límite de eliminaciones', { exact: true }).selectOption('10');
    await expect.poll(async () => (await snapshot(b))?.network.lobby?.ffa?.settings.eliminationLimit).toBe(10);
    await b.getByRole('button', { name: 'Estoy listo' }).click(); await a.getByRole('button', { name: 'Iniciar partida' }).click();
    await expect(a.getByRole('button', { name: 'Haz clic para jugar' })).toBeVisible({ timeout: 15000 });
    await a.getByRole('button', { name: 'Haz clic para jugar' }).click();
    await expect.poll(async () => (await snapshot(a))?.locked).toBe(true);
    await a.keyboard.press('2'); await expect.poll(async () => (await snapshot(a))?.combat.weapon).toBe('ow-m4');
    await a.mouse.move(0, 0);
    let mouseX = 0, mouseY = 0;
    const victim = (await snapshot(b))!.network.sessionId;
    for (let count = 1; count <= 10; count++) {
      if ((await snapshot(a))!.combat.ammo < 6) {
        await expect.poll(async () => { const s = (await snapshot(a))!; return s.network.serverTick >= s.combat.readyTick && !s.combat.fireHeld; }).toBe(true);
        await a.keyboard.press('r'); await expect.poll(async () => (await snapshot(a))?.combat.ammo, { timeout: 5000 }).toBeGreaterThanOrEqual(6);
      }
      await expect.poll(async () => {
        const s = (await snapshot(a))!, p = s.network.authoritative?.players.find(p => p.id === victim);
        return p?.combat.alive && s.network.serverTick >= p.combat.protectedUntilTick;
      }, { timeout: 7000 }).toBe(true);
      const s = (await snapshot(a))!, target = s.network.authoritative!.players.find(p => p.id === victim)!.state.position;
      const yaw = Math.atan2(target.x - s.state.position.x, target.z - s.state.position.z);
      const delta = Math.atan2(Math.sin(yaw - s.yaw), Math.cos(yaw - s.yaw));
      mouseX += Math.round(delta / 0.002); mouseY += Math.round(-s.pitch / 0.002);
      await a.mouse.move(mouseX, mouseY);
      await expect.poll(async () => { const actual = (await snapshot(a))!.yaw; return Math.abs(Math.atan2(Math.sin(yaw - actual), Math.cos(yaw - actual))); }).toBeLessThan(0.02);
      await a.mouse.down();
      try { await expect.poll(async () => (await snapshot(a))?.combat.eliminations, { timeout: 5000, intervals: [50, 100] }).toBe(count); }
      finally { await a.mouse.up(); }
      if (count === 1) {
        await expect(b.getByTestId('damage-feedback')).toBeVisible();
        await expect(b.getByTestId('damage-direction')).toBeVisible();
        await expect(b.getByTestId('elimination-notice')).toHaveText('Ana te sacó de la junta con la pistola OW-2000');
        await b.screenshot({ path: info.outputPath('eliminated-by.png') });
      }
    }
    for (const p of pages) {
      await expect(p.getByRole('heading', { name: '¡Gana Ana!' })).toBeVisible();
      await expect(p.getByText('Se alcanzó el límite de eliminaciones.')).toBeVisible();
      const result = (await snapshot(p))!.network.lobby!.ffa!.result!;
      expect(result.reason).toBe('limit'); expect(result.ranking[0]).toMatchObject({ name: 'Ana', eliminations: 10 });
    }
    await a.screenshot({ path: info.outputPath('ffa-limit-winner.png') });
    await info.attach('ffa-limit.json', { body: JSON.stringify((await snapshot(a))!.network.lobby, null, 2), contentType: 'application/json' });
    expect(errors).toEqual([]);
  } finally {
    for (const [i, p] of pages.entries()) if (!p.isClosed()) await info.attach(`ffa-last-${i}.json`, { body: JSON.stringify(await snapshot(p) ?? null, null, 2), contentType: 'application/json' });
    for (const c of contexts) await c.close();
  }
});
