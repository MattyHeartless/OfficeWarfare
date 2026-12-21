import { test, expect } from '@playwright/test';

test('la portada muestra al godín y cambia entre menú, modos y configuraciones', async ({ page }) => {
  test.setTimeout(290000);
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto('/?renderer=webgl2');
  await expect(page.getByRole('heading', { name: 'Office Warfare.' })).toBeVisible();
  await expect(page.getByText('Prueba', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /Iniciar partida/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Crea tu godín/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Configuraciones/ })).toBeVisible();
  await expect(page.locator('.home-stage-canvas canvas')).toHaveAttribute('aria-label', /Tu godín en su escritorio/, { timeout: 30000 });
  await expect.poll(() => page.evaluate(() => Boolean(window.__officeDebug)), { timeout: 200000 }).toBe(true);
  const before = await page.evaluate(() => window.__officeDebug!.snapshot().state.position);
  await page.getByRole('button', { name: /Iniciar partida/ }).click();
  await expect(page.getByRole('button', { name: /Iniciar partida/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Solo/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /En grupo/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Volver al menú principal' })).toBeFocused();
  await page.getByRole('button', { name: 'Volver al menú principal' }).click();
  await expect(page.getByRole('button', { name: /Iniciar partida/ })).toBeFocused();
  await page.getByRole('button', { name: /Configuraciones/ }).click();
  const settings = page.getByRole('dialog', { name: 'Configuraciones' });
  await expect(settings).toBeVisible();
  await settings.getByLabel('Resolución de la vista').fill('0.7');
  await expect.poll(() => page.evaluate(() => window.__officeDebug!.snapshot().renderScale)).toBe(0.7);
  await page.keyboard.press('Escape');
  await expect(settings).toHaveCount(0);
  await page.getByRole('button', { name: /Crea tu godín/ }).click();
  const creator = page.getByRole('dialog', { name: 'Crear personaje' });
  await expect(creator).toBeVisible();
  await creator.getByLabel('Tu nombre').fill('Godín de prueba');
  await creator.getByRole('button', { name: 'Guardar personaje' }).click();
  await expect(creator).toHaveCount(0);
  await expect(page.getByText('Godín de prueba', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => window.__officeDebug!.snapshot().state.position)).toEqual(before);
  expect(errors).toEqual([]);
});

test('los cajones abren al señalarlos y «Iniciar partida» lleva a Solo o En grupo', async ({ page }) => {
  await page.goto('/?renderer=webgl2');
  const start = page.getByRole('button', { name: /Iniciar partida/ });
  await expect(start).toBeVisible({ timeout: 30000 });
  await expect(page.locator('.home-drawer')).toHaveCount(5);
  await start.hover();
  await page.getByRole('button', { name: /Iniciar partida/ }).click();
  await page.getByRole('button', { name: /En grupo/ }).click();
  await expect(page).toHaveURL(/entrada=grupo/);
});
