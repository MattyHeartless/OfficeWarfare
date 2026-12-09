import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const snapshot = (p: Page) => p.evaluate(() => window.__officeDebug!.snapshot());
async function enter(p: Page) {
  await p.goto('/?map=corporate-floor-practice&entrada=solo&renderer=webgl2');
  await p.getByRole('button', { name: 'Entrar a la oficina' }).click({ timeout: 30000 });
  await expect.poll(async () => (await snapshot(p)).locked).toBe(true);
}

test('C más W permite avanzar agachado y Esc limpia las teclas', async ({ page }, info) => {
  await enter(page); const initial = (await snapshot(page)).state.position.z;
  await page.keyboard.down('c'); await page.keyboard.down('w');
  await expect.poll(async () => (await snapshot(page)).state.crouched).toBe(true);
  await expect.poll(async () => (await snapshot(page)).state.position.z).toBeGreaterThan(initial + 0.5);
  expect(page.isClosed()).toBe(false);
  await page.screenshot({ path: info.outputPath('crouch-and-walk.png') });
  await page.keyboard.up('c');
  await expect.poll(async () => (await snapshot(page)).state.crouched).toBe(false);
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await snapshot(page)).locked).toBe(false);
  const intent = (await snapshot(page)).intent;
  expect(intent.crouch).toBe(false); expect(intent.moveZ).toBe(0);
  await page.keyboard.up('w');
});

test('cancela atajos recibidos durante el juego, sin activarlos como acciones ni bloquear el menú', async ({ page }, info) => {
  await enter(page); await page.keyboard.press('2');
  await expect.poll(async () => (await snapshot(page)).intent.slot).toBe(2);
  // Eventos DOM comprueban la cancelación de eventos entregados: no prueban atajos reservados del navegador.
  const checks = await page.evaluate(() => {
    return [
      { code: 'KeyR', ctrlKey: true }, { code: 'KeyW', ctrlKey: true }, { code: 'Digit1', metaKey: true },
      { code: 'KeyF', altKey: true }, { code: 'F5' }, { code: 'ControlLeft', ctrlKey: true }
    ].map(options => {
      const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...options });
      document.dispatchEvent(event);
      return { code: options.code, canceled: event.defaultPrevented, intent: window.__officeDebug!.snapshot().intent };
    });
  });
  for (const check of checks) {
    expect(check.canceled).toBe(true); expect(check.intent.reload).toBe(false); expect(check.intent.moveZ).toBe(0);
    expect(check.intent.crouch).toBe(false); expect(check.intent.slot).toBe(2); expect(check.intent.transform).toBe(false);
  }
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await snapshot(page)).locked).toBe(false);
  const outside = await page.evaluate(() => {
    const event = new KeyboardEvent('keydown', { code: 'KeyR', ctrlKey: true, bubbles: true, cancelable: true });
    document.dispatchEvent(event); return event.defaultPrevented;
  });
  expect(outside).toBe(false);
  await page.getByRole('button', { name: 'Opciones', exact: true }).click();
  await page.getByLabel('Campo de visión').fill('100');
  await info.attach('delivered-shortcuts.json', { body: JSON.stringify(checks, null, 2), contentType: 'application/json' });
});
