import { expect, test } from '@playwright/test';
import type { ArenaSimulation } from '../../packages/simulation/src/index';

test('Prop Hunt muestra quién te encontró incluso al soltar el mouse', async ({ page }, info) => {
  await page.goto('/?map=office-tower-props&entrada=solo&renderer=webgl2');
  await page.getByRole('button', { name: 'Entrar a la oficina' }).click({ timeout: 30000 });
  // Estado de eliminación de prueba: verifica la presentación de Prop Hunt, no un duelo de red.
  await page.evaluate(() => {
    const debug = window.__officeDebug as unknown as { local: ArenaSimulation };
    const p = debug.local.players.get('local')!;
    p.role = 'hunter'; p.found = true; p.combat.alive = false; p.combat.health = 0; p.combat.deaths++;
    p.combat.respawnTick = debug.local.tick + 180;
    p.combat.lastElimination = { tick: debug.local.tick, byId: 'hunter', byName: 'NOXHI', cause: 'shot' };
  });
  await expect(page.getByTestId('elimination-notice')).toHaveText('NOXHI te sacó de la junta');
  await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate(() => window.__officeDebug!.snapshot().locked)).toBe(false);
  await expect(page.getByTestId('elimination-notice')).toBeVisible();
  await page.screenshot({ path: info.outputPath('prop-hunt-eliminated-by.png') });
});
