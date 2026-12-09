import { expect, test } from '@playwright/test';

test('pistola y rifle recargan solos con animación y sonido, sin pulsar R', async ({ page }, info) => {
  await page.goto('/?map=corporate-floor-practice&entrada=solo&renderer=webgl2');
  await page.getByRole('button', { name: 'Entrar a la oficina' }).click({ timeout: 30000 });
  const state = () => page.evaluate(() => window.__officeDebug!.snapshot());
  for (let shot = 1; shot <= 12; shot++) {
    await expect.poll(async () => (await state()).combat.state).toBe('Idle');
    await page.mouse.click(700, 400);
    await expect.poll(async () => (await state()).combat.shots).toBe(shot);
  }
  await expect.poll(async () => (await state()).combat.state).toBe('Reloading');
  await expect.poll(async () => (await state()).weapon.activeClip).toBe('ReloadEmpty');
  expect((await state()).combat.ammo).toBe(0);
  await page.screenshot({ path: info.outputPath('pistol-auto-reload.png') });
  await expect.poll(async () => (await state()).combat.ammo).toBe(12);
  expect((await state()).combat.reserve).toBe(48);
  expect((await state()).combat.reloads).toBe(1);
  await page.keyboard.press('2'); await expect.poll(async () => (await state()).combat.weapon).toBe('ow-m4');
  await expect.poll(async () => (await state()).combat.state).toBe('Idle');
  await page.mouse.down();
  try { await expect.poll(async () => (await state()).combat.state, { timeout: 7000, intervals: [50, 100] }).toBe('Reloading'); }
  finally { await page.mouse.up(); }
  await expect.poll(async () => (await state()).weapon.activeClip).toBe('ReloadEmpty');
  await page.screenshot({ path: info.outputPath('rifle-auto-reload.png') });
  await expect.poll(async () => (await state()).combat.ammo).toBe(30);
  const end = await state(); expect(end.combat.reserve).toBe(90); expect(end.combat.reloads).toBe(2);
  expect(end.audio.reloadsStarted).toBe(2);
  await info.attach('auto-reload.json', { body: JSON.stringify({ combat: end.combat, audio: end.audio }, null, 2), contentType: 'application/json' });
});
