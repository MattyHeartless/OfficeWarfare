// Prueba de carga repetible: mete jugadores automáticos a una partida de Todos contra todos y mide.
// Local (servidor aparte, con base de datos de prueba; no toca el que está en marcha):
//   node_modules/.bin/tsx tools/load-test.ts local 8,16,30 60 salida.json
// Por la dirección pública (usa el servidor en marcha y el túnel de esta computadora):
//   node_modules/.bin/tsx tools/load-test.ts https://tu-dominio 8 60 salida.json
import { spawn, execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import type { ChildProcess } from 'node:child_process';
import { connect, createServer } from 'node:net';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@colyseus/sdk';
import type { Room } from '@colyseus/sdk';
import { networkConfig, roomConfig } from '../packages/game-config/src/index';
import { neutralInput } from '../packages/protocol/src/index';

const [target = 'local', sizes = '8', secondsText = '60', output = 'load-test.json'] = process.argv.slice(2);
const seconds = Number(secondsText), root = fileURLToPath(new URL('../', import.meta.url));
const local = target === 'local', gamePort = 2767, apiPort = 2775, proxyPort = 2780;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const pct = (v: number[], p: number) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))]! : 0; };
const round = (v: number, d = 1) => Number(v.toFixed(d));

// Paso intermedio que cuenta los bytes que de verdad viajan entre jugadores y servidor.
const wire = { down: 0, up: 0, extensions: '' };
const proxy = createServer((player) => {
  const server = connect(gamePort, '127.0.0.1');
  let head = true;
  player.on('data', (d) => { wire.up += d.length; server.write(d); });
  server.on('data', (d) => {
    wire.down += d.length; player.write(d);
    if (head) { const match = /sec-websocket-extensions: ([^\r\n]+)/i.exec(d.toString('latin1')); if (match) wire.extensions = match[1]!; head = false; }
  });
  for (const [a, b] of [[player, server], [server, player]] as const) { a.on('close', () => b.destroy()); a.on('error', () => b.destroy()); }
});

/** Bytes que el programa del túnel ha subido y bajado de internet (macOS). */
async function tunnelBytes() {
  try {
    const read = async (command: string, args: string[]) => (await promisify(execFile)(command, args)).stdout;
    const pid = (await read('pgrep', ['-x', 'cloudflared'])).split('\n')[0]!;
    const row = (await read('nettop', ['-P', '-L', '1', '-x', '-t', 'external', '-J', 'bytes_in,bytes_out', '-p', pid])).trim().split('\n').at(-1)!.split(',');
    return { up: Number(row[1]), down: Number(row[2]) };
  } catch { return null; }
}
/** Segundos de procesador gastados desde que arrancó, y memoria actual. */
function usage(pid: number) {
  const [time, rss] = execFileSync('ps', ['-o', 'time=,rss=', '-p', String(pid)]).toString().trim().split(/\s+/);
  return { cpuSeconds: time!.split(':').reduce((total, part) => total * 60 + Number(part), 0), ramMB: Number(rss) / 1024 };
}

async function run(count: number) {
  let server: ChildProcess | undefined;
  if (local) {
    const db = join(mkdtempSync(join(tmpdir(), 'ow-load-')), 'test.db');
    server = spawn(process.execPath, [process.env['OW_SERVER'] ?? 'apps/game-server/dist/main.js'], { cwd: root, env: { ...process.env, PORT: String(gamePort), API_PORT: String(apiPort), HOST: '127.0.0.1', OW_DB: db }, stdio: 'ignore' });
    await pause(1500);
  }
  const pid = server?.pid ?? Number(execFileSync('pgrep', ['-f', 'apps/game-server/dist/main.js']).toString().split('\n')[0]);
  const endpoint = local ? `ws://127.0.0.1:${proxyPort}` : `${target.replace(/^http/, 'ws')}/game`;
  const options = (i: number) => ({ version: networkConfig.protocolVersion, mode: 'ffa', mapId: 'office-tower', name: `Prueba ${i + 1}`, ...(i === 0 ? { roomName: 'PRUEBA DE CARGA' } : {}) });
  const bots: { room: Room; snapshots: number; arrivals: number[]; rtt: number[]; pings: Map<number, number>; measuring: boolean }[] = [];
  const server_ = { tick: [] as number[], sim: [] as number[], ram: [] as number[] };
  let lobby: { phase: string; ffa?: { revision: number; settings: { mapId: string } } } | undefined;
  let measuring = false;
  const joinTimes: number[] = [];
  try {
    for (let i = 0; i < count; i++) {
      const client = new Client(endpoint), start = performance.now();
      const room = i === 0 ? await client.create(roomConfig.name, options(i)) : await client.joinById(bots[0]!.room.roomId, options(i));
      joinTimes.push(performance.now() - start);
      room.reconnection.enabled = false;
      const bot = { room, snapshots: 0, arrivals: [] as number[], rtt: [] as number[], pings: new Map<number, number>(), measuring: false };
      bots.push(bot);
      room.onMessage('snapshot', (s: { lobby?: typeof lobby; metrics: { tickRate: number; simulationMs: number } }) => {
        if (i === 0) { lobby = s.lobby; if (measuring) { server_.tick.push(s.metrics.tickRate); server_.sim.push(s.metrics.simulationMs); } }
        if (measuring) { bot.snapshots++; bot.arrivals.push(performance.now()); }
      });
      room.onMessage('pong', (p: { nonce: number }) => { const sent = bot.pings.get(p.nonce); if (sent !== undefined && measuring) bot.rtt.push(performance.now() - sent); });
      for (const type of ['chat', 'notice', 'reward', 'kick-poll', 'kick-result', 'kicked']) room.onMessage(type, () => undefined);
      if (i === 0) { await pause(300); room.send('lobby', { type: 'max-players', maxPlayers: 32 }); await pause(300); room.send('lobby', { type: 'ffa-settings', settings: { durationSeconds: 900, eliminationLimit: 100 } }); await pause(300); }
    }
    for (const bot of bots.slice(1)) bot.room.send('lobby', { type: 'ready', ready: true });
    await pause(1000);
    bots[0]!.room.send('lobby', { type: 'start' });
    for (let i = 0; i < 40 && lobby?.phase !== 'loading'; i++) await pause(100);
    for (const bot of bots) bot.room.send('lobby', { type: 'loaded', mapId: lobby!.ffa!.settings.mapId, revision: lobby!.ffa!.revision });
    for (let i = 0; i < 100 && lobby?.phase !== 'playing'; i++) await pause(100);
    if (lobby?.phase !== 'playing') throw new Error(`La partida no empezó (${lobby?.phase}).`);

    // Cada jugador hace siempre lo mismo: camina, gira, dispara y recarga, a 30 órdenes por segundo.
    let step = 0, nonce = 0, sentInputs = 0;
    const inputs = setInterval(() => {
      step++;
      bots.forEach((bot, i) => {
        const t = step + i * 17, yaw = Math.atan2(Math.sin(t / 40 + i), Math.cos(t / 40 + i));
        bot.room.send('input', { ...neutralInput(step, yaw, 0), moveZ: 1, moveX: Math.floor(t / 90) % 2 ? 1 : -1, fire: t % 20 < 4, reload: t % 300 === 0, jump: t % 150 === 0 });
        if (measuring) sentInputs++;
      });
    }, 1000 / networkConfig.simulationHz);
    const pings = setInterval(() => { for (const bot of bots) { bot.pings.set(++nonce, performance.now()); bot.room.send('ping', { nonce }); } }, 1000);

    await pause(5000);
    const before = { down: wire.down, up: wire.up }, tunnelBefore = local ? null : await tunnelBytes();
    measuring = true;
    const cpuBefore = usage(pid).cpuSeconds, started = performance.now();
    while (performance.now() - started < seconds * 1000) { await pause(2000); server_.ram.push(usage(pid).ramMB); }
    measuring = false;
    const elapsed = (performance.now() - started) / 1000, cpuSeconds = usage(pid).cpuSeconds - cpuBefore;
    const tunnelAfter = local ? null : await tunnelBytes();
    clearInterval(inputs); clearInterval(pings);

    const down = local ? wire.down - before.down : tunnelAfter!.down - tunnelBefore!.down;
    const up = local ? wire.up - before.up : tunnelAfter!.up - tunnelBefore!.up;
    const gaps = bots.flatMap((b) => b.arrivals.slice(1).map((a, i) => a - b.arrivals[i]!));
    const rtt = bots.flatMap((b) => b.rtt);
    const snapshots = bots.reduce((a, b) => a + b.snapshots, 0);
    const connection = bots[0]!.room.connection as unknown as { transport?: { ws?: { extensions?: string } } };
    const result = {
      jugadores: count, segundos: round(elapsed), via: local ? 'local' : target,
      compresion: (local ? wire.extensions : connection.transport?.ws?.extensions) || 'ninguna',
      entrarMs: round(pct(joinTimes, 0.5)),
      bajadaPorJugadorKBs: round(down / elapsed / count / 1000), bajadaTotalMbit: round(down * 8 / elapsed / 1e6, 2),
      subidaPorJugadorKBs: round(up / elapsed / count / 1000, 2), bytesPorEnvio: round(down / Math.max(1, snapshots), 0),
      GBporHora: round(down / elapsed * 3600 / 1e9, 2),
      enviosPorSegundoPorJugador: round(snapshots / elapsed / count), ordenesPorSegundoPorJugador: round(sentInputs / elapsed / count),
      pingMs: { normal: round(pct(rtt, 0.5)), p95: round(pct(rtt, 0.95)), max: round(pct(rtt, 1)) },
      entreEnviosMs: { normal: round(pct(gaps, 0.5)), p95: round(pct(gaps, 0.95)), max: round(pct(gaps, 1)), cortesDeMas100: gaps.filter((g) => g > 100).length, de: gaps.length },
      servidor: { cpuPorciento: round(cpuSeconds / elapsed * 100), ramMB: round(Math.max(...server_.ram), 0), pasosPorSegundo: round(pct(server_.tick, 0.5)), pasoMsP95: round(pct(server_.sim, 0.95), 2) }
    };
    console.log(JSON.stringify(result));
    return result;
  } finally {
    for (const bot of bots) if (bot.room.connection.isOpen) await bot.room.leave().catch(() => undefined);
    await pause(500);
    server?.kill();
    await pause(500);
  }
}

if (local) await new Promise<void>((resolve) => proxy.listen(proxyPort, '127.0.0.1', resolve));
const results = [];
for (const size of sizes.split(',')) results.push(await run(Number(size)));
writeFileSync(output, JSON.stringify(results, null, 2));
proxy.close();
process.exit(0);
