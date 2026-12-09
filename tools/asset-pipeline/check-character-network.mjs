import { mkdir } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';

const browser = await chromium.launch({ channel: 'chrome' });
const pages = [];
const errors = [];
const state = (page) => page.evaluate(() => window.__officeDebug.snapshot());

try {
  for (const [name, head, color] of [['Ana', 'queso', '#c62828'], ['Bruno', 'payaso', '#1b7fd1']]) {
    const context = await browser.newContext({ viewport: { width: 1200, height: 850 } });
    await context.addInitScript(({ head, color }) => {
      localStorage.setItem('ow.character-look.v1', JSON.stringify({
        cabeza: head, torso: 'camisa', piernas: 'vestir', zapatos: 'vestir',
        accesorio: 'ninguno', colores: { torso: color },
      }));
    }, { head, color });
    const page = await context.newPage();
    pages.push(page);
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto('http://127.0.0.1:5181/?map=corporate-floor-practice&renderer=webgl2');
    await expect(page.getByRole('button', { name: 'Entrar a la oficina' })).toBeEnabled({ timeout: 30000 });
    await page.getByRole('button', { name: 'Recorrer en grupo' }).click();
    await page.getByLabel('Tu nombre').fill(name);
    await page.getByRole('button', { name: 'Conectar a una sala' }).click();
    await expect(page.getByRole('button', { name: 'Entrar a la sala' })).toBeEnabled({ timeout: 15000 });
  }
  const [first, second] = pages;
  await expect.poll(async () => (await state(first)).remoteAvatars).toBe(1);
  await expect.poll(async () => (await state(second)).remoteAvatars).toBe(1);
  const firstRemote = (await state(first)).avatarModels[0];
  const secondRemote = (await state(second)).avatarModels[0];
  expect(firstRemote.meshes.some((mesh) => mesh.name === 'Cabeza_payaso')).toBe(true);
  expect(secondRemote.meshes.some((mesh) => mesh.name === 'Cabeza_queso')).toBe(true);
  const torsoColor = (avatar) => avatar.meshes.find((mesh) => mesh.name === 'Torso_camisa_primitive0').color;
  expect(torsoColor(firstRemote)).not.toBe(torsoColor(secondRemote));
  const own = (await state(first)).network.sessionId;
  const appearance = (await state(second)).network.authoritative.players.find((player) => player.id === own).appearance;

  await first.getByRole('button', { name: 'Entrar a la sala' }).click();
  await first.keyboard.down('d');
  await expect.poll(async () => (await state(second)).avatarModels[0].clip).toBe('Caminar');
  await first.keyboard.up('d');
  await first.keyboard.down('Control');
  await expect.poll(async () => (await state(second)).avatarModels[0].clip).toBe('Agachado_Idle');
  await first.keyboard.up('Control');
  await expect.poll(async () => (await state(second)).avatarModels[0].weaponAttached).toBe(true);
  await first.mouse.down({ button: 'right' });
  await first.mouse.move(600, 510);
  await expect.poll(async () => (await state(second)).network.authoritative.players.find(player => player.id === own).combat.state).toBe('Aiming');
  const alignment = async () => {
    const observed = await state(second);
    const model = observed.avatarModels[0];
    const muzzle = model.muzzle;
    const hammer = model.hammer;
    const player = observed.network.authoritative.players.find(player => player.id === own);
    const direction = muzzle.map((value, index) => value - hammer[index]);
    const length = Math.hypot(...direction);
    const forward = [Math.sin(player.yaw) * Math.cos(player.pitch), -Math.sin(player.pitch), Math.cos(player.yaw) * Math.cos(player.pitch)];
    return direction.reduce((sum, value, index) => sum + value * forward[index] / length, 0);
  };
  await expect.poll(alignment).toBeGreaterThan(0.97);
  await first.keyboard.down('Control');
  await expect.poll(async () => (await state(second)).avatarModels[0].clip).toBe('Agachado_Idle');
  await expect.poll(alignment).toBeGreaterThan(0.97);
  await first.keyboard.up('Control');
  const aimingState = await state(first);
  await first.evaluate((movementY) => document.dispatchEvent(new MouseEvent('mousemove', { movementY })), (0.4 - aimingState.pitch) / 0.002);
  await expect.poll(alignment).toBeGreaterThan(0.97);
  await first.mouse.down();
  await expect.poll(async () => (await state(second)).avatarModels[0].weaponClip).toBe('Fire');
  await first.mouse.up();
  await first.mouse.up({ button: 'right' });
  await first.keyboard.press('r');
  await expect.poll(async () => (await state(second)).avatarModels[0].weaponClip).toBe('Reload');

  await first.keyboard.press('Escape');
  await first.reload();
  await first.waitForFunction(() => !!window.__officeDebug);
  await expect.poll(async () => (await state(first)).network.phase, { timeout: 20000 }).toBe('connected');
  expect((await state(first)).network.sessionId).toBe(own);
  expect((await state(second)).network.authoritative.players.find((player) => player.id === own).appearance).toEqual(appearance);
  await second.getByRole('button', { name: 'Entrar a la sala' }).click();
  await expect.poll(async () => (await state(second)).locked).toBe(true);
  const start = (await state(second)).network.serverTick;
  await second.keyboard.down('s');
  await expect.poll(async () => (await state(second)).network.serverTick).toBeGreaterThan(start + 22);
  await second.keyboard.up('s');
  const observer = await state(second);
  const target = observer.network.authoritative.players.find(player => player.id === own).state.position;
  const position = observer.state.position;
  const yaw = Math.atan2(target.x - position.x, target.z - position.z);
  const yawDelta = Math.atan2(Math.sin(yaw - observer.yaw), Math.cos(yaw - observer.yaw));
  const pitch = Math.atan2(observer.cameraY - 1.2, Math.hypot(target.x - position.x, target.z - position.z));
  await second.evaluate(({ movementX, movementY }) => document.dispatchEvent(new MouseEvent('mousemove', { movementX, movementY })),
    { movementX: yawDelta / 0.002, movementY: (pitch - observer.pitch) / 0.002 });
  await mkdir('docs/evidence/remote-equipment', { recursive: true });
  await second.screenshot({ path: 'docs/evidence/remote-equipment/remote-pistol.png' });
  expect(errors).toEqual([]);
  console.log('Personajes distintos, movimiento, postura y reconexión comprobados.');
} finally {
  await browser.close();
}
