import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
async function snapshot(page: Page) { return page.evaluate(() => { if (!window.__officeDebug) throw new Error('No existe el diagnóstico de desarrollo.'); return window.__officeDebug.snapshot(); }); }
async function ready(page: Page, url = '/?map=corporate-floor-practice&renderer=webgl2') {
  await page.goto(url);
  await expect(page.getByRole('button', { name: /Entrar a la oficina/ })).toBeEnabled({ timeout: 30000 });
}
async function enter(page: Page) {
  await page.getByRole('button', { name: /Entrar a la oficina|Continuar recorrido/ }).click();
  await expect.poll(async () => (await snapshot(page)).locked).toBe(true);
}
async function ticks(page: Page, count: number) {
  const start = (await snapshot(page)).tick;
  await expect.poll(async () => (await snapshot(page)).tick, { timeout: 10000 }).toBeGreaterThanOrEqual(start + count);
}
test('dibuja la oficina en WebGL2 y aplica los ajustes reales', async ({ page }, info) => {
  const errors: string[] = []; page.on('pageerror', (error) => errors.push(error.message));
  await ready(page);
  await expect(page.getByRole('heading', { name: 'Office Warfare.' })).toBeVisible();
  await expect(page.getByTestId('backend')).toHaveText('WebGL2');
  await page.getByRole('button', { name: 'Opciones' }).click();
  await page.getByLabel('Campo de visión').fill('105');
  await page.getByLabel('Sensibilidad del mouse').fill('1.8');
  await page.getByLabel('Resolución de la vista').fill('0.6');
  await page.getByLabel('Sombras', { exact: true }).uncheck();
  await page.getByLabel('Balanceo al caminar').check();
  await page.getByRole('button', { name: 'Volver' }).click();
  await expect.poll(async () => (await snapshot(page)).renderScale).toBe(0.6);
  await expect.poll(async () => (await snapshot(page)).fov).toBeGreaterThan(1.8);
  await page.screenshot({ path: info.outputPath('menu.png') });
  await enter(page); await ticks(page, 3);
  await page.screenshot({ path: info.outputPath('office.png') });
  expect(errors).toEqual([]);
});
test('WASD, mouse, salto, postura, zoom y pausa usan entradas reales', async ({ page }, info) => {
  await ready(page); await enter(page); await ticks(page, 2);
  const start = await snapshot(page);
  await page.keyboard.down('w');
  // La notificación de captura puede llegar después de la primera tecla; no debe borrarla.
  await page.evaluate(() => document.dispatchEvent(new Event('pointerlockchange')));
  await ticks(page, 20); await page.keyboard.up('w');
  expect((await snapshot(page)).state.position.z).toBeGreaterThan(start.state.position.z + 1.5);
  await ticks(page, 12);
  await page.keyboard.down('Space');
  await expect.poll(async () => (await snapshot(page)).state.position.y).toBeGreaterThan(0.6);
  await page.keyboard.up('Space'); await ticks(page, 35);
  expect((await snapshot(page)).state.position.y).toBeCloseTo(0);
  // Un toque completo entre pasos también debe conservarse hasta el siguiente tick.
  await page.keyboard.press('Space');
  await expect.poll(async () => (await snapshot(page)).state.position.y).toBeGreaterThan(0.3);
  await ticks(page, 35);
  await page.keyboard.down('Control'); await ticks(page, 2);
  expect((await snapshot(page)).state.crouched).toBe(true);
  await page.keyboard.up('Control'); await ticks(page, 2);
  expect((await snapshot(page)).state.crouched).toBe(false);
  const beforeLook = await snapshot(page);
  await page.mouse.move(900, 420);
  await expect.poll(async () => Math.abs((await snapshot(page)).yaw - beforeLook.yaw)).toBeGreaterThan(0.05);
  const fov = (await snapshot(page)).fov;
  await page.mouse.down({ button: 'right' }); await ticks(page, 12);
  expect((await snapshot(page)).fov).toBeLessThan(fov - 0.1);
  await page.mouse.up({ button: 'right' });
  await page.screenshot({ path: info.outputPath('movement.png') });
  // Escape real libera Pointer Lock, limpia W y deja de consumir pasos.
  await page.keyboard.down('w'); await ticks(page, 2); await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: /Continuar recorrido/ })).toBeVisible();
  const paused = await snapshot(page);
  await page.waitForTimeout(200);
  expect((await snapshot(page)).tick).toBe(paused.tick);
  await page.keyboard.up('w'); await enter(page); await ticks(page, 15);
  expect(Math.hypot((await snapshot(page)).state.velocity.x, (await snapshot(page)).state.velocity.z)).toBe(0);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Volver al punto de inicio' }).click();
  expect((await snapshot(page)).state.position).toEqual({ x: 0, y: 0, z: -11 });
});
test('cierra entradas al perder foco', async ({ page }) => {
  await ready(page); await enter(page); await page.keyboard.down('w'); await ticks(page, 3);
  // blur es un evento de ciclo de página, no una llamada al controlador de juego.
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect.poll(async () => (await snapshot(page)).locked).toBe(false);
  await page.keyboard.up('w'); await enter(page); await ticks(page, 15);
  expect((await snapshot(page)).state.velocity.z).toBe(0);
});
test('el paso bajo bloquea de pie y deja pasar agachado sin atravesar el techo', async ({ page }, info) => {
  await ready(page); await enter(page);
  // Aproximación lenta: el viaje CDP no debe hacer que el test rebase el pasillo.
  await page.keyboard.down('Control'); await page.keyboard.down('d');
  await expect.poll(async () => (await snapshot(page)).state.position.x, { timeout: 12000, intervals: [50] }).toBeGreaterThan(11.2);
  await page.keyboard.up('d'); await ticks(page, 10);
  await page.keyboard.up('Control'); await ticks(page, 3);
  await info.attach('entrance.json', { body: JSON.stringify(await snapshot(page), null, 2), contentType: 'application/json' });
  expect((await snapshot(page)).state.position.x).toBeGreaterThan(10.85);
  expect((await snapshot(page)).state.position.x).toBeLessThan(13.1);
  await page.keyboard.down('w'); await ticks(page, 50);
  expect((await snapshot(page)).state.position.z).toBeCloseTo(-7.35);
  await page.keyboard.down('Control');
  await expect.poll(async () => (await snapshot(page)).state.position.z, { intervals: [50] }).toBeGreaterThan(-6);
  await page.keyboard.up('w'); await ticks(page, 10);
  await page.keyboard.up('Control'); await ticks(page, 2);
  const underRoof = await snapshot(page);
  expect(underRoof.state.crouched).toBe(true);
  expect(underRoof.cameraY).toBeLessThan(1.3);
  await page.keyboard.down('w');
  await expect.poll(async () => (await snapshot(page)).state.position.z, { intervals: [50] }).toBeGreaterThan(-2.4);
  await page.keyboard.up('w'); await ticks(page, 4);
  expect((await snapshot(page)).state.crouched).toBe(false);
});
test('muestra un error útil si no hay motor gráfico disponible', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(navigator, 'gpu', { value: undefined }); HTMLCanvasElement.prototype.getContext = () => null; });
  await page.goto('/');
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByRole('button', { name: /Volver a cargar/ })).toBeEnabled();
});
test('selecciona automáticamente un motor disponible y publica medidas', async ({ page }, info) => {
  const errors: string[] = []; page.on('pageerror', (error) => errors.push(error.message));
  await ready(page, '/?map=corporate-floor-practice');
  await expect(page.getByTestId('backend')).toHaveText(/WebGPU|WebGL2/);
  if (process.env['PW_WEBGPU'] === '1') await expect(page.getByTestId('backend')).toHaveText('WebGPU');
  await enter(page); await ticks(page, 90); await page.keyboard.press('Escape');
  await page.getByText('Diagnóstico', { exact: true }).click();
  await expect(page.getByText('Triángulos visibles', { exact: true })).toBeVisible();
  const measured = (await snapshot(page)).diagnostics;
  expect(measured?.fps).toBeGreaterThan(0);
  expect(measured?.drawCalls).toBeGreaterThan(0);
  expect(measured?.triangles).toBeGreaterThan(0);
  await info.attach('renderer.json', { body: JSON.stringify(await snapshot(page), null, 2), contentType: 'application/json' });
  await info.attach('browser.json', { body: JSON.stringify(await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const debug = gl?.getExtension('WEBGL_debug_renderer_info');
    const renderer: string | null = gl && debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) as string : null;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return { userAgent: navigator.userAgent, renderer, logicalCpus: navigator.hardwareConcurrency, pixelRatio: devicePixelRatio, viewport: { width: innerWidth, height: innerHeight } };
  }), null, 2), contentType: 'application/json' });
  expect(errors).toEqual([]);
});
