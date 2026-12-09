import { chromium, expect } from '@playwright/test';
const browser = await chromium.launch();
const a = await browser.newPage({ viewport: { width: 1000, height: 760 } });
const b = await browser.newPage({ viewport: { width: 1000, height: 760 } });
try {
  for (const [page, name] of [[a, 'Ana'], [b, 'Bruno']]) {
    await page.goto('http://127.0.0.1:5173/?renderer=webgl2');
    await expect(page.getByRole('button', { name: /Entrar a la oficina/ })).toBeEnabled();
    await page.getByLabel('Resolución de la vista').fill('0.7');
    await page.getByLabel('Sombras', { exact: true }).uncheck();
    await page.getByRole('button', { name: 'Recorrer en grupo' }).click();
    await page.getByLabel('Tu nombre').fill(name);
    await page.getByRole('button', { name: 'Conectar a una sala' }).click();
    await expect(page.getByRole('button', { name: 'Entrar a la sala' })).toBeEnabled();
  }
  await a.getByRole('button', { name: 'Entrar a la sala' }).click();
  await expect(a.getByRole('button', { name: 'Entrar a la sala' })).toBeHidden();
  await a.keyboard.down('w');
  await expect.poll(() => a.evaluate(() => window.__officeDebug?.snapshot().state.position.z), { timeout: 10000 }).toBeGreaterThan(-7.5);
  await a.keyboard.up('w'); await a.keyboard.press('Escape');
  await b.getByRole('button', { name: 'Entrar a la sala' }).click();
  await expect(b.getByRole('button', { name: 'Entrar a la sala' })).toBeHidden();
  await b.screenshot({ path: 'docs/evidence/phase-2/shared-preview.png' });
  for (const page of [b, a]) {
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Salir de la sala' }).click();
  }
  console.log('Captura guardada; ambos invitados salieron de la sala.');
} finally { await browser.close(); }
