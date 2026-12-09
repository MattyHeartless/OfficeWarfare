import { expect, test } from '@playwright/test';
import type { ArenaSimulation } from '../../packages/simulation/src/index';

for (const map of ['corporate-floor-practice', 'office-tower-props']) test(`daño visible, dirección y limpieza en ${map}`, async ({ page }, info) => {
  await page.goto(`/?map=${map}&entrada=solo&renderer=webgl2`);
  await page.getByRole('button', { name: 'Entrar a la oficina' }).click({ timeout: 30000 });
  await expect.poll(() => page.evaluate(() => window.__officeDebug!.snapshot().locked)).toBe(true);
  await expect(page.getByTestId('damage-feedback')).toHaveCount(0);
  // Estado oficial de prueba para inspeccionar presentación; el duelo FFA cubre impactos de red reales.
  await page.evaluate(() => {
    const debug = window.__officeDebug as unknown as { local: ArenaSimulation };
    const p = debug.local.players.get('local')!;
    p.combat.health -= 25;
    p.combat.lastDamage = { tick: debug.local.tick, amount: 25, origin: { ...p.state.position, x: p.state.position.x - 4 } };
  });
  await expect(page.getByTestId('damage-feedback')).toBeVisible();
  await expect(page.getByTestId('damage-direction')).toBeVisible();
  await page.screenshot({ path: info.outputPath('damage.png') });
  await expect(page.getByTestId('damage-feedback')).toHaveCount(0);
});
