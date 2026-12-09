import { test, expect } from '@playwright/test';
import { spawn } from 'node:child_process';
import { createConnection } from 'node:net';

test('el build abre el edificio como escenario inicial con recursos locales',async({page},info)=>{
  const errors:string[]=[],external:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(r.url().startsWith('http')&&!r.url().startsWith('http://127.0.0.1:4173'))external.push(r.url());});
  await page.goto('/?renderer=webgl2&entrada=solo');
  await expect(page.getByRole('button',{name:/Entrar a la oficina/})).toBeEnabled({timeout:30000});
  await expect(page.getByRole('button',{name:/Shooter/})).toHaveAttribute('aria-pressed','true');
  await page.getByRole('button',{name:/Entrar a la oficina/}).click();
  await expect(page.getByTestId('ammo')).toHaveText('12 / 60');
  expect(await page.evaluate(()=>'__officeDebug' in window)).toBe(false);
  await page.screenshot({path:info.outputPath('office-tower-production.png')});
  expect(errors).toEqual([]);expect(external).toEqual([]);
});
test('el build dibuja la arena y no expone herramientas internas', async ({ page }, info) => {
  const errors: string[] = []; page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/?map=corporate-floor-practice&renderer=webgl2');
  const enter = page.getByRole('button', { name: /Entrar a la oficina/ });
  await expect(enter).toBeEnabled({ timeout: 30000 });
  expect(await page.evaluate(() => '__officeDebug' in window)).toBe(false);
  await expect(page.getByText('Diagnóstico', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Modelo OW-2000', { exact: true })).toHaveCount(0);
  await enter.click();
  await expect.poll(() => page.evaluate(() => document.pointerLockElement?.tagName)).toBe('CANVAS');
  await page.screenshot({ path: info.outputPath('production-office.png') });
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: /Continuar recorrido/ })).toBeVisible();
  expect(errors).toEqual([]);
});
test('el cliente de producción entra a una sala del servidor compilado', async ({ browser }, info) => {
  const server = spawn(process.execPath, ['apps/game-server/dist/main.js'], { env: { ...process.env, HOST: '127.0.0.1', PORT: '2567' }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let logs = ''; server.stdout.on('data', (data: Buffer) => { logs = (logs + data.toString()).slice(-10000); }); server.stderr.on('data', (data: Buffer) => { logs = (logs + data.toString()).slice(-10000); });
  const a = await browser.newContext(), b = await browser.newContext();
  try {
    await expect.poll(() => new Promise<boolean>((resolve) => { const socket = createConnection(2567, '127.0.0.1'); socket.once('connect', () => { socket.end(); resolve(true); }); socket.once('error', () => resolve(false)); })).toBe(true);
    const first = await a.newPage(), second = await b.newPage();
    for (const [page, name] of [[first, 'Producción A'], [second, 'Producción B']] as const) {
      await page.addInitScript((value) => { localStorage.setItem('ow.player-name.v1', value); localStorage.setItem('ow.character-look.v1', '{"cabeza":"queso","torso":"camisa","piernas":"vestir","zapatos":"vestir","accesorio":"ninguno","colores":{}}'); }, name);
      await page.goto('/?map=corporate-floor-practice&renderer=webgl2');
      await expect(page.getByRole('button', { name: /Entrar a la oficina/ })).toBeEnabled();
      await page.getByRole('button', { name: 'Opciones' }).click(); await page.getByLabel('Resolución de la vista').fill('0.5'); await page.getByLabel('Sombras', { exact: true }).uncheck(); await page.getByRole('button', { name: 'Volver' }).click();
      await page.getByRole('button', { name: 'Oficina en grupo' }).click();
      await page.getByRole('button', { name: 'Conectar a una sala' }).click();
      await expect(page.getByRole('button', { name: 'Entrar a la sala' })).toBeEnabled();
    }
    await expect(first.getByTestId('player-count')).toHaveText('2/8');
    await expect(second.getByTestId('player-count')).toHaveText('2/8');
    expect(await first.evaluate(() => '__officeDebug' in window)).toBe(false);
    await first.getByRole('button', { name: 'Entrar a la sala' }).click();
    await first.screenshot({ path: info.outputPath('production-shared.png') });
  } finally {
    await a.close(); await b.close();
    if (server.exitCode === null) await new Promise<void>((resolve) => { server.once('exit', () => resolve()); server.kill('SIGTERM'); });
    await info.attach('server.log', { body: logs, contentType: 'text/plain' });
  }
});
