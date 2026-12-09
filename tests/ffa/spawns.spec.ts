import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const snapshot = (p: Page) => p.evaluate(() => window.__officeDebug?.snapshot());
for (const map of ['office-tower', 'office-tower-props']) test(`dos clientes empiezan en pisos distintos en ${map}`, async ({ browser }, info) => {
  const contexts = [await browser.newContext({ viewport: { width: 1000, height: 760 } }), await browser.newContext({ viewport: { width: 900, height: 700 } })];
  const pages: Page[] = [];
  try {
    for (const [i, c] of contexts.entries()) {
      const p = await c.newPage(); pages.push(p);
      await p.addInitScript(name => {
        localStorage.setItem('ow.character-look.v1', JSON.stringify({ cabeza: 'queso', torso: 'camisa', piernas: 'vestir', zapatos: 'vestir', accesorio: 'ninguno', colores: {} }));
        localStorage.setItem('ow.player-name.v1', name);
      }, i ? 'Bruno' : 'Ana');
      await p.goto(`/?map=${map}&entrada=grupo&renderer=webgl2`);
      await p.getByRole('button', { name: 'Conectar a una sala' }).click({ timeout: 60000 });
      await expect(p.getByRole('region', { name: 'Sala de espera' })).toBeVisible();
    }
    const a = pages[0]!, b = pages[1]!;
    if (map === 'office-tower-props') await a.getByLabel('Tiempo para esconderse').selectOption('15');
    await b.getByRole('button', { name: 'Estoy listo' }).click(); await a.getByRole('button', { name: 'Iniciar partida' }).click();
    for (const p of pages) await expect.poll(async () => (await snapshot(p))?.network.lobby?.phase, { timeout: 60000 }).toBe('playing');
    const data = await Promise.all(pages.map(snapshot));
    expect(data[0]!.network.roomId).toBe(data[1]!.network.roomId);
    expect(Math.abs(data[0]!.state.position.y - data[1]!.state.position.y)).toBeGreaterThan(3);
    if (map === 'office-tower-props') await expect.poll(async () => (await snapshot(a))?.network.authoritative?.hunt?.phase, { timeout: 20000 }).toBe('hunting');
    for (const [i, p] of pages.entries()) {
      await p.getByRole('button', { name: 'Haz clic para jugar' }).click();
      const height = (await snapshot(p))!.state.position.y;
      await expect.poll(async () => (await snapshot(p))?.locked).toBe(true);
      await p.screenshot({ path: info.outputPath(`floor-${i}.png`) });
      expect(Math.abs((await snapshot(p))!.state.position.y - height)).toBeLessThan(0.1);
      await p.keyboard.press('Escape');
    }
    await info.attach('positions.json', { body: JSON.stringify(await Promise.all(pages.map(snapshot)), null, 2), contentType: 'application/json' });
    for (const p of pages) await p.getByRole('button', { name: /^Salir de la (partida|sala)$/ }).click();
  } finally { for (const c of contexts) await c.close(); }
});
