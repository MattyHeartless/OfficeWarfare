import { test, expect, chromium } from '@playwright/test';
import type { Page, BrowserContext } from '@playwright/test';
import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { createConnection } from 'node:net';
import { NetworkProxy } from '../helpers/network-proxy';
let server: ChildProcess;
let proxy: NetworkProxy;
let logs = '';
async function debug(page: Page) { return page.evaluate(() => { if (!window.__officeDebug) throw new Error('Falta diagnóstico.'); return window.__officeDebug.snapshot(); }); }
async function join(page: Page, name: string, map = 'corporate-floor-practice') {
  await page.addInitScript((value) => { localStorage.setItem('ow.player-name.v1', value); localStorage.setItem('ow.character-look.v1', '{"cabeza":"queso","torso":"camisa","piernas":"vestir","zapatos":"vestir","accesorio":"ninguno","colores":{}}'); }, name);
  await page.goto(`/?map=${map}&renderer=webgl2`);
  await expect(page.getByRole('button', { name: /Entrar a la oficina/ })).toBeEnabled({ timeout: 30000 });
  await page.getByRole('button', { name: 'Opciones' }).click();
  await page.getByLabel('Resolución de la vista').fill('0.5');
  await page.getByLabel('Sombras', { exact: true }).uncheck();
  await page.getByRole('button', { name: 'Volver' }).click();
  await page.getByRole('button', { name: 'Oficina en grupo' }).click();
  await page.getByRole('button', { name: /Conectar a una sala/ }).click();
  await expect(page.getByRole('button', { name: 'Entrar a la sala' })).toBeEnabled({ timeout: 20000 });
}
test.beforeEach(async () => {
  logs = '';
  server = spawn(process.execPath, ['apps/game-server/dist/main.js'], { env: { ...process.env, HOST: '127.0.0.1', PORT: '2568', LOBBY: '0' }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stdout?.on('data', (data: Buffer) => { logs = (logs + data.toString()).slice(-20000); });
  server.stderr?.on('data', (data: Buffer) => { logs = (logs + data.toString()).slice(-20000); });
  await expect.poll(() => new Promise<boolean>((resolve) => { const socket = createConnection(2568, '127.0.0.1'); socket.once('connect', () => { socket.end(); resolve(true); }); socket.once('error', () => resolve(false)); }), { timeout: 10000 }).toBe(true);
  proxy = new NetworkProxy(2568, 2570); await proxy.listen();
});

test('edificio: dos navegadores comparten puertas y viaje real de ascensor hasta piso seis', async ({browser},info)=>{
  const other=await chromium.launch(), a=await browser.newContext({viewport:{width:1000,height:760}}), b=await other.newContext({viewport:{width:800,height:720}});
  const first=await a.newPage(), second=await b.newPage();
  try {
    await join(first,'Mapa Ana','office-tower');await join(second,'Mapa Bruno','office-tower');
    const own=(await debug(first)).network.sessionId;
    await first.getByRole('button',{name:'Entrar a la sala'}).click();
    await expect.poll(async()=>(await debug(first)).locked).toBe(true);
    async function move(x:number,z:number) {
      const steer=async()=>{const s=await debug(first), yaw=Math.atan2(x-s.state.position.x,z-s.state.position.z), delta=Math.atan2(Math.sin(yaw-s.yaw),Math.cos(yaw-s.yaw));
        await first.evaluate(dx=>document.dispatchEvent(new MouseEvent('mousemove',{movementX:dx})),delta/0.002);return Math.hypot(s.state.position.x-x,s.state.position.z-z);};
      await steer();await first.keyboard.down('w');
      try { await expect.poll(steer,{timeout:10000,intervals:[50]}).toBeLessThan(0.24); }
      finally {await first.keyboard.up('w');}
      const tick=(await debug(first)).network.serverTick;await expect.poll(async()=>(await debug(first)).network.serverTick).toBeGreaterThan(tick+3);
    }
    await move(8.2,2.8);await move(9.2,2.8);await first.keyboard.press('e');
    await expect.poll(async()=>(await debug(second)).network.authoritative?.mapState.doors[0]?.open).toBe(true);
    await move(8.2,2.8);await move(8.2,0);await move(11,0);await first.keyboard.press('e');
    await expect.poll(async()=>(await debug(second)).network.authoritative?.mapState.doors[2]?.open).toBe(true);
    const doorTick=(await debug(first)).network.serverTick;await expect.poll(async()=>(await debug(first)).network.serverTick).toBeGreaterThan(doorTick+24);
    await move(13.1,0);await first.keyboard.press('6');
    await expect.poll(async()=>(await debug(second)).network.authoritative?.mapState.lift.target).toBe(5);
    await expect.poll(async()=>(await debug(second)).network.authoritative?.mapState.lift.floor,{timeout:15000}).toBe(5);
    await expect.poll(async()=>(await debug(first)).state.position.y).toBeCloseTo(18,1);
    expect((await debug(second)).network.authoritative!.players.find(p=>p.id===own)!.state.position.y).toBeCloseTo(18,1);
    const arrival=(await debug(first)).network.serverTick;await expect.poll(async()=>(await debug(first)).network.serverTick).toBeGreaterThan(arrival+24);
    await move(11,0);await move(8.2,0);
    expect(((await debug(first)).map.visual as {activeFloors:number[]}).activeFloors).toEqual([5,6]);
    await first.screenshot({path:info.outputPath('office-tower-sixth-floor.png')});
    await info.attach('building-network.json',{body:JSON.stringify([await debug(first),await debug(second)],null,2),contentType:'application/json'});
  } finally {if(!first.isClosed()&&!second.isClosed())await info.attach('last-building-state.json',{body:JSON.stringify([await debug(first),await debug(second)],null,2),contentType:'application/json'});await a.close();await b.close();await other.close();}
});
test.afterEach(async ({}, info) => {
  await proxy?.close();
  if (server && server.exitCode === null) await new Promise<void>((resolve) => { server.once('exit', () => resolve()); server.kill('SIGTERM'); });
  await info.attach('server.log', { body: logs, contentType: 'text/plain' });
});
test('dos navegadores ven avatares y confirman movimiento, pausa y reconexión real', async ({ browser }, info) => {
  const secondBrowser = await chromium.launch();
  const a = await browser.newContext({ viewport: { width: 1000, height: 760 } });
  const b = await secondBrowser.newContext({ viewport: { width: 800, height: 720 } });
  const first = await a.newPage(), second = await b.newPage();
  try {
    await join(first, 'Ana'); await join(second, 'Bruno');
    await expect.poll(async () => (await debug(first)).remoteAvatars).toBe(1);
    await expect.poll(async () => (await debug(second)).remoteAvatars).toBe(1);
    const own = (await debug(first)).network.sessionId;
    await first.getByRole('button', { name: 'Entrar a la sala' }).click();
    await expect.poll(async () => (await debug(first)).locked).toBe(true);
    await first.keyboard.down('d');
    await expect.poll(async () => (await debug(second)).network.authoritative?.players.find((p) => p.id === own)?.state.position.x ?? 0).toBeGreaterThan(1.2);
    const contactTick = (await debug(second)).network.serverTick;
    await expect.poll(async () => (await debug(second)).network.serverTick).toBeGreaterThan(contactTick + 8);
    expect((await debug(second)).network.authoritative!.players.find((p) => p.id === own)!.state.position.x).toBeLessThanOrEqual(1.30001);
    await first.keyboard.up('d');
    await first.keyboard.down('w');
    await expect.poll(async () => (await debug(second)).network.authoritative?.players.find((p) => p.id === own)?.state.position.z ?? -11, { timeout: 10000 }).toBeGreaterThan(-9);
    await first.keyboard.up('w'); await first.keyboard.press('Escape');
    const remoteTick = (await debug(second)).network.serverTick;
    await expect.poll(async () => (await debug(first)).network.serverTick).toBeGreaterThan(remoteTick + 5);
    await second.getByRole('button', { name: 'Entrar a la sala' }).click();
    await expect.poll(async () => (await debug(second)).locked).toBe(true);
    await second.screenshot({ path: info.outputPath('two-players.png') });
    proxy.cut();
    await expect.poll(async () => (await debug(first)).network.phase).toBe('reconnecting');
    await expect.poll(async () => (await debug(second)).network.phase).toBe('reconnecting');
    // Corte real de sockets durante cinco segundos, no un estado de UI simulado.
    await new Promise((resolve) => setTimeout(resolve, 5000)); proxy.resume();
    await expect.poll(async () => (await debug(first)).network.phase, { timeout: 10000 }).toBe('connected');
    await expect.poll(async () => (await debug(second)).network.phase, { timeout: 10000 }).toBe('connected');
    expect((await debug(first)).network.sessionId).toBe(own);
    expect((await debug(first)).network.players).toHaveLength(2);
    await first.reload();
    await first.waitForFunction(() => !!window.__officeDebug);
    await expect.poll(async () => (await debug(first)).network.phase, { timeout: 20000 }).toBe('connected');
    expect((await debug(first)).network.sessionId).toBe(own);
    await info.attach('two-players.json', { body: JSON.stringify([await debug(first), await debug(second)], null, 2), contentType: 'application/json' });
    await first.getByRole('button', { name: 'Salir de la partida' }).click();
    await expect.poll(async () => (await debug(second)).network.players.length).toBe(1);
  } finally {
    if (!first.isClosed() && !second.isClosed()) await info.attach('last-two-players-state.json', { body: JSON.stringify([await debug(first), await debug(second)], null, 2), contentType: 'application/json' });
    await a.close(); await b.close(); await secondBrowser.close();
  }
});
test('ocho clientes gráficos independientes comparten sala en dos procesos de navegador', async ({ browser }, info) => {
  const secondBrowser = await chromium.launch();
  const contexts: BrowserContext[] = []; const pages: Page[] = [];
  try {
    for (let i = 0; i < 8; i++) {
      const context = await (i < 4 ? browser : secondBrowser).newContext({ viewport: { width: 800, height: 720 } }); contexts.push(context);
      const page = await context.newPage(); pages.push(page); await join(page, `Persona ${i + 1}`);
    }
    for (const page of pages) {
      await expect.poll(async () => (await debug(page)).network.players.length, { timeout: 15000 }).toBe(8);
      await expect.poll(async () => (await debug(page)).remoteAvatars, { timeout: 15000 }).toBe(7);
    }
    const snapshots = await Promise.all(pages.map(debug));
    expect(new Set(snapshots.map((s) => s.network.sessionId)).size).toBe(8);
    expect(new Set(snapshots.map((s) => s.network.roomId)).size).toBe(1);
    await pages[0]!.screenshot({ path: info.outputPath('eight-players.png') });
    await info.attach('eight-players.json', { body: JSON.stringify({ snapshots, upstreamBytes: proxy.upstreamBytes, downstreamBytes: proxy.downstreamBytes }, null, 2), contentType: 'application/json' });
  } finally { for (const context of contexts) await context.close(); await secondBrowser.close(); }
});
test('mantiene confirmaciones con latencia y jitter medidos', async ({ browser }, info) => {
  const context = await browser.newContext(); const page = await context.newPage();
  const errors: string[] = []; page.on('pageerror', (error) => errors.push(error.message));
  try {
    await join(page, 'Latencia'); const measurements = [];
    for (const rtt of [0, 80, 150, 250]) {
      proxy.setLatency(rtt, rtt ? 30 : 0);
      await page.getByRole('button', { name: 'Entrar a la sala' }).click();
      await expect.poll(async () => (await debug(page)).locked).toBe(true);
      // Movimiento lateral breve lejos de los muebles; servidor sigue a 30 Hz.
      await page.keyboard.down('d'); const tick = (await debug(page)).network.serverTick;
      await expect.poll(async () => (await debug(page)).network.serverTick, { timeout: 10000 }).toBeGreaterThan(tick + 60);
      await page.keyboard.up('d'); await page.keyboard.press('Escape');
      await expect.poll(async () => (await debug(page)).network.pendingInputs, { timeout: 5000 }).toBeLessThan(30);
      const state = await debug(page); expect(state.network.latencyMs).not.toBeNull();
      if (rtt) expect(state.network.latencyMs!).toBeGreaterThan(rtt / 2);
      await expect.poll(async () => {
        const frame = await debug(page);
        const own = frame.network.authoritative?.players.find((p) => p.id === frame.network.sessionId);
        return own?.state.velocity.x === 0 && frame.state.velocity.x === 0;
      }).toBe(true);
      const settled = await debug(page);
      expect(settled.network.serverTickRate).toBeGreaterThan(27);
      const official = settled.network.authoritative!.players.find((p) => p.id === settled.network.sessionId)!;
      expect(Math.abs(official.state.position.x - settled.state.position.x)).toBeLessThan(0.05);
      measurements.push({ configuredRoundTripMs: rtt, jitterMs: rtt ? 30 : 0, snapshot: settled });
      // Regresar al centro sin cambiar estado por una herramienta de prueba.
      await page.getByRole('button', { name: 'Entrar a la sala' }).click(); await page.keyboard.down('a');
      const backTick = (await debug(page)).network.serverTick;
      await expect.poll(async () => (await debug(page)).network.serverTick, { timeout: 10000 }).toBeGreaterThan(backTick + 60);
      await page.keyboard.up('a'); await page.keyboard.press('Escape');
    }
    await info.attach('latency.json', { body: JSON.stringify(measurements, null, 2), contentType: 'application/json' });
  } finally {
    if (!page.isClosed()) await info.attach('last-latency-state.json', { body: JSON.stringify({ snapshot: await debug(page), errors, serverExitCode: server.exitCode, proxy: { upstream: proxy.upstreamBytes, downstream: proxy.downstreamBytes } }, null, 2), contentType: 'application/json' });
    await context.close();
  }
});

test('duelo real: apuntar, cuatro impactos, eliminacion, reaparicion y recarga sincronizada', async ({browser}, info) => {
  const secondBrowser=await chromium.launch();
  const a=await browser.newContext({viewport:{width:1000,height:760}}), b=await secondBrowser.newContext({viewport:{width:800,height:720}});
  const first=await a.newPage(), second=await b.newPage();
  try {
    await join(first,'Ana'); await join(second,'Bruno');
    const targetId=(await debug(second)).network.sessionId;
    await second.getByRole('button',{name:'Entrar a la sala'}).click();
    await expect.poll(async()=>(await debug(second)).audio.bufferReady).toBe(true);
    await first.getByRole('button',{name:'Entrar a la sala'}).click();
    await expect.poll(async()=>(await debug(first)).locked).toBe(true);
    // El mismo evento que consume InputManager, sin cambiar posiciones ni estado oficial.
    await first.evaluate(()=>document.dispatchEvent(new MouseEvent('mousemove',{movementX:Math.PI/2/0.002})));
    await expect.poll(async()=>(await debug(first)).yaw).toBeCloseTo(Math.PI/2,2);
    const own=()=>debug(first), target=async()=>(await debug(second)).network.authoritative!.players.find(p=>p.id===targetId)!;
    const protection=(await target()).combat.protectedUntilTick;
    await expect.poll(async()=>(await own()).network.serverTick).toBeGreaterThan(protection);
    for(let shot=1;shot<=4;shot++) {
      await first.mouse.down();
      await expect.poll(async()=>(await own()).combat.shots).toBe(shot);
      await first.mouse.up();
      await expect.poll(async()=>(await target()).combat.health).toBe(100-shot*25);
      const ready=(await own()).combat.readyTick;
      await expect.poll(async()=>(await own()).network.serverTick).toBeGreaterThanOrEqual(ready);
    }
    expect((await own()).combat.eliminations).toBe(1); expect((await target()).combat.deaths).toBe(1);
    expect((await target()).combat.alive).toBe(false);
    await expect.poll(async()=>(await debug(second)).audio.shotsStarted).toBe(4);
    expect((await debug(second)).audio.lastMix!.pan).toBeLessThan(0);
    expect((await debug(second)).audio.lastMix!.gain).toBeLessThan(1);
    expect((await debug(first)).audio.shotsStarted).toBe(4);
    await info.attach('elimination.json',{body:JSON.stringify([await debug(first),await debug(second)],null,2),contentType:'application/json'});
    await expect.poll(async()=>(await target()).combat.alive,{timeout:7000}).toBe(true);
    expect((await target()).combat.health).toBe(100);
    await first.keyboard.press('r');
    await expect.poll(async()=>(await own()).combat.state).toBe('Reloading');
    await expect.poll(async()=>(await own()).combat.ammo).toBe(12);
    expect((await own()).combat.reserve).toBe(56);
    await first.screenshot({path:info.outputPath('combat-duel.png')});
    await info.attach('combat-duel.json',{body:JSON.stringify([await debug(first),await debug(second)],null,2),contentType:'application/json'});
  } finally { if (!first.isClosed() && !second.isClosed()) await info.attach('last-combat-state.json',{body:JSON.stringify([await debug(first),await debug(second)],null,2),contentType:'application/json'}); await a.close(); await b.close(); await secondBrowser.close(); }
});
