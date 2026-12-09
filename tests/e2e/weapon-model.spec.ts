import { test, expect } from '@playwright/test';
test('carga OW-2000 con texturas locales y reproduce las cuatro animaciones', async ({ page }, info) => {
  const errors: string[] = []; page.on('pageerror', (error) => errors.push(error.message));
  const external: string[] = [];
  page.on('request', (request) => { if (request.url().startsWith('http') && !request.url().startsWith('http://127.0.0.1:5173')) external.push(request.url()); });
  await page.goto('/?map=corporate-floor-practice&renderer=webgl2&debug=1');
  await expect(page.getByRole('button', { name: /Entrar a la oficina/ })).toBeEnabled({ timeout: 30000 });
  const model = () => page.evaluate(() => window.__officeDebug!.snapshot().weapon);
  expect((await model()).meshes).toBe(8); expect((await model()).triangles).toBe(11770);
  await expect.poll(async () => (await model()).texturesReady).toBe(true);
  expect((await model()).sockets).toEqual(['Muzzle', 'EjectPort']);
  const bindPose = (await model()).pose;
  await page.getByText('Modelo OW-2000', { exact: true }).click();
  const clips = [['Ver disparo', 'Fire'], ['Ver último disparo', 'FireLast'], ['Ver recarga', 'Reload'], ['Ver recarga vacía', 'ReloadEmpty']] as const;
  const playback = [];
  for (const [label, clip] of clips) {
    await page.getByRole('button', { name: label, exact: true }).click();
    await expect.poll(async () => (await model()).activeClip).toBe(clip);
    await expect.poll(async () => (await model()).playing).toBe(false);
    expect((await model()).elapsedSeconds).toBeCloseTo(clip.startsWith('Fire') ? 0.18333 : 1.66667, 3);
    if (clip === 'FireLast') expect((await model()).pose['Slide']).not.toEqual(bindPose['Slide']);
    playback.push(await model());
  }
  await page.getByRole('button', { name: 'Restablecer modelo' }).click();
  expect((await model()).pose).toEqual(bindPose);
  await page.getByRole('button', { name: /Entrar a la oficina/ }).click();
  await expect(page.getByRole('button', { name: /Entrar a la oficina/ })).toBeHidden();
  await expect.poll(async () => page.evaluate(() => window.__officeDebug!.snapshot().tick)).toBeGreaterThan(3);
  await page.screenshot({ path: info.outputPath('ow-2000-first-person.png') });
  await info.attach('weapon-model.json', { body: JSON.stringify(await model(), null, 2), contentType: 'application/json' });
  await info.attach('weapon-animations.json', { body: JSON.stringify(playback, null, 2), contentType: 'application/json' });
  expect(external).toEqual([]); expect(errors).toEqual([]);
});
