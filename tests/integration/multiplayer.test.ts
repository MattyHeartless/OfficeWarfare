import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Client } from '@colyseus/sdk';
import type { Room } from '@colyseus/sdk';
import { arenaSnapshotSchema, neutralInput } from '@office/protocol';
import type { ArenaSnapshot } from '@office/protocol';
import { networkConfig, roomConfig } from '@office/game-config';
import { createGameServer } from '../../apps/game-server/src/server';
let server: ReturnType<typeof createGameServer>;
let endpoint = '';
const rooms: Room[] = [];
async function join(id?: string, name = 'Prueba', mapId: 'office-tower' | 'corporate-floor-practice' = 'corporate-floor-practice') {
  const client = new Client(endpoint), options = { version: networkConfig.protocolVersion, name, mapId };
  const room = id ? await client.joinById(id, options) : await client.create(roomConfig.name, options);
  room.onMessage('notice', () => undefined); room.onMessage('pong', () => undefined);
  room.onMessage<unknown>('snapshot', (payload) => { arenaSnapshotSchema.parse(payload); });
  rooms.push(room); return room;
}
function waitSnapshot(room: Room, predicate: (snapshot: ArenaSnapshot) => boolean = () => true, timeout = 5000): Promise<ArenaSnapshot> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { unbind(); reject(new Error('La sala no publicó el estado esperado.')); }, timeout);
    const unbind = room.onMessage<unknown>('snapshot', (payload) => {
      const snapshot = arenaSnapshotSchema.parse(payload);
      if (predicate(snapshot)) { clearTimeout(timer); unbind(); resolve(snapshot); }
    });
  });
}
beforeEach(async () => {
  server = createGameServer({ reconnectSeconds: 0.6, lobby: false }); await server.listen(0, '127.0.0.1');
  const address = server.transport.server?.address(); if (!address || typeof address === 'string') throw new Error('Sin puerto.');
  endpoint = `ws://127.0.0.1:${address.port}`;
});
afterEach(async () => {
  for (const room of rooms.splice(0)) { room.reconnection.enabled = false; await room.leave(); }
  await server.gracefullyShutdown(false);
});
describe('Salas reales con SDK y WebSocket', () => {
  it('mantiene 30 pasos reales por segundo con un único reloj activo', async () => {
    const a = await join(); const start = await waitSnapshot(a);
    const after = await waitSnapshot(a, (s) => s.tick >= start.tick + 48, 2200);
    expect(after.metrics.tickRate).toBeGreaterThan(27); expect(after.metrics.tickRate).toBeLessThan(35);
  });
  it('dos clientes comparten movimiento oficial y se rechaza manipular posición', async () => {
    const a = await join(undefined, 'Ana'), b = await join(a.roomId, 'Bruno');
    await waitSnapshot(a, (s) => s.players.length === 2);
    let sequence = 0;
    const timer = setInterval(() => a.send('input', { ...neutralInput(sequence++), moveZ: 1 }), 1000 / 30);
    let moved: ArenaSnapshot;
    try { moved = await waitSnapshot(b, (s) => (s.players.find((p) => p.id === a.sessionId)?.state.position.z ?? -11) > -9); }
    finally { clearInterval(timer); }
    expect(moved.players.find((p) => p.id === a.sessionId)?.lastProcessedSequence).toBeGreaterThan(5);
    a.send('input', { ...neutralInput(sequence++), position: { x: 1000, y: 0, z: 0 } });
    const checked = await waitSnapshot(b, (s) => s.metrics.rejectedInputs > 0);
    expect(checked.players.find((p) => p.id === a.sessionId)?.state.position.x).toBe(0);
  });
  it('resuelve combate en WebSocket, rechaza dano inventado y conserva inventario al reconectar', async () => {
    const a = await join(undefined, 'Ana'), b = await join(a.roomId, 'Bruno');
    await waitSnapshot(a, s => s.tick > 31 && s.players.length === 2);
    a.send('input', { ...neutralInput(0, Math.PI / 2), fire: true });
    const hit = await waitSnapshot(b, s => s.players.find(p => p.id === b.sessionId)?.combat.health === 75);
    expect(hit.players.find(p => p.id === a.sessionId)?.combat.ammo).toBe(11);
    a.send('input', { ...neutralInput(1), damage: 999, health: 100, ammo: 999, targetId: b.sessionId });
    const rejected = await waitSnapshot(b, s => s.metrics.rejectedInputs > 0);
    expect(rejected.players.find(p => p.id === b.sessionId)?.combat.health).toBe(75);
    a.reconnection.enabled = false; const token = a.reconnectionToken; a.connection.close(1000);
    await waitSnapshot(b, s => s.players.some(p => p.id === a.sessionId && !p.connected));
    const restored = await new Client(endpoint).reconnect(token); rooms.push(restored);
    restored.onMessage('notice', () => undefined);
    const state = await waitSnapshot(restored);
    expect(state.players.find(p => p.id === a.sessionId)?.combat.ammo).toBe(11);
  });
  it('aisla mapas y sincroniza una puerta con intenciones de dos clientes reales', async () => {
    const a=await join(undefined,'Ana','office-tower'), b=await join(a.roomId,'Bruno','office-tower');
    const apart=await join(undefined,'Aparte');
    expect((await waitSnapshot(apart)).mapId).toBe('corporate-floor-practice');
    let latest=await waitSnapshot(a,s=>s.players.length===2), seq=0;
    const unbind=a.onMessage<unknown>('snapshot',payload=>{latest=arenaSnapshotSchema.parse(payload);});
    const move=async(x:number,z:number)=>{
      const timer=setInterval(()=>{const p=latest.players.find(p=>p.id===a.sessionId)!.state.position,dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz);a.send('input',{...neutralInput(seq++),moveX:d<0.12?0:dx/d,moveZ:d<0.12?0:dz/d});},1000/30);
      try { await waitSnapshot(a,s=>{const p=s.players.find(p=>p.id===a.sessionId)!.state.position;return Math.hypot(x-p.x,z-p.z)<0.15;}); }
      finally {clearInterval(timer);}
    };
    try {
      await move(8.2,2.8);await move(9.2,2.8);
      a.send('input',{...neutralInput(seq++),interact:true});
      const opened=await waitSnapshot(b,s=>s.mapState.doors[0]?.open===true);
      expect(opened.mapId).toBe('office-tower');expect(opened.players).toHaveLength(2);
      await expect(join(a.roomId,'Mapa incorrecto')).rejects.toThrow();
    } finally {unbind();}
  });
  it('acepta ocho plazas, rechaza la novena y aísla otra sala', async () => {
    const first = await join();
    for (let i = 1; i < 8; i++) await join(first.roomId, `Persona ${i}`);
    expect((await waitSnapshot(first, (s) => s.players.length === 8)).players).toHaveLength(8);
    await expect(join(first.roomId, 'Extra')).rejects.toThrow();
    const isolated = await join(undefined, 'Aparte');
    expect((await waitSnapshot(isolated)).players).toHaveLength(1);
    expect(isolated.roomId).not.toBe(first.roomId);
  });
  it('reconecta con la misma identidad, descarta cola vieja y retira reservas vencidas', async () => {
    const a = await join(undefined, 'Ana'), b = await join(a.roomId, 'Bruno');
    await waitSnapshot(a, (s) => s.players.length === 2);
    a.reconnection.enabled = false; const token = a.reconnectionToken, id = a.sessionId;
    a.send('input', neutralInput(100)); a.connection.close(1000);
    await waitSnapshot(b, (s) => s.players.some((p) => p.id === id && !p.connected));
    const restored = await new Client(endpoint).reconnect(token); restored.onMessage('notice', () => undefined); restored.onMessage<unknown>('snapshot', (payload) => { arenaSnapshotSchema.parse(payload); }); rooms.push(restored);
    const snapshot = await waitSnapshot(restored, (s) => s.players.some((p) => p.id === id && p.connected));
    expect(restored.sessionId).toBe(id); expect(snapshot.players).toHaveLength(2);
    restored.reconnection.enabled = false; restored.connection.close(1000);
    await waitSnapshot(b, (s) => s.players.length === 1);
    await expect(new Client(endpoint).reconnect(restored.reconnectionToken)).rejects.toThrow();
  });
  it('aplica límite de transporte antes de aceptar mensajes demasiado grandes', async () => {
    const a = await join(), b = await join(a.roomId, 'Observador'); a.reconnection.enabled = false;
    await waitSnapshot(b, (s) => s.players.length === 2);
    a.send('input', { ...neutralInput(0), padding: 'x'.repeat(2048) });
    const snapshot = await waitSnapshot(b, (s) => s.players.some((p) => p.id === a.sessionId && !p.connected));
    expect(snapshot.players.find((p) => p.id === a.sessionId)?.lastProcessedSequence).toBe(-1);
  });
  it('rechaza nombres con contenido no permitido', async () => { await expect(join(undefined, '<script>')).rejects.toThrow(); });
  it('no aumenta velocidad por acumular entradas y rechaza duplicadas', async () => {
    const a = await join(), b = await join(a.roomId, 'Observador');
    await waitSnapshot(b, (s) => s.players.length === 2);
    for (let sequence = 0; sequence < 40; sequence++) a.send('input', { ...neutralInput(sequence), moveZ: 1 });
    const snapshot = await waitSnapshot(b, (s) => s.players.some((p) => p.id === a.sessionId && p.lastProcessedSequence === 39));
    expect(snapshot.players.find((p) => p.id === a.sessionId)!.state.position.z + 11).toBeLessThan(1.5);
    const rejected = snapshot.metrics.rejectedInputs;
    a.send('input', neutralInput(39));
    await waitSnapshot(b, (s) => s.metrics.rejectedInputs > rejected);
  });
  it('acepta el origen HTTPS de un túnel de desarrollo', async () => {
    const client = new Client(endpoint, { headers: { Origin: 'https://prueba.trycloudflare.com' } });
    const room = await client.create(roomConfig.name, { version: networkConfig.protocolVersion, name: 'Tunel' });
    rooms.push(room);
    expect((await waitSnapshot(room)).players.some((player) => player.name === 'Tunel')).toBe(true);
  });
  it.each(['http://prueba.trycloudflare.com', 'https://prueba.trycloudflare.com.evil.example', 'https://trycloudflare.com'])(
    'rechaza un origen que no coincide con el túnel permitido %s', async (origin) => {
      const client = new Client(endpoint, { headers: { Origin: origin } });
      await expect(client.create(roomConfig.name, { version: networkConfig.protocolVersion, name: 'Tunel' })).rejects.toBeDefined();
    });
  it('rechaza un origen de navegador no permitido antes de abrir WebSocket', async () => {
    const client = new Client(endpoint, { headers: { Origin: 'https://origen-no-permitido.example' } });
    await expect(client.create(roomConfig.name, { version: 3, name: 'Origen' })).rejects.toThrow();
  });
  it('cierra la conexión que supera la cuota sin detener a la otra persona', async () => {
    const a = await join(), b = await join(a.roomId, 'Observador'); a.reconnection.enabled = false;
    await waitSnapshot(b, (s) => s.players.length === 2);
    for (let sequence = 0; sequence < 100; sequence++) a.send('input', neutralInput(sequence));
    const before = await waitSnapshot(b, (s) => s.players.some((p) => p.id === a.sessionId && !p.connected));
    const after = await waitSnapshot(b, (s) => s.tick > before.tick + 3);
    expect(after.players.find((p) => p.id === b.sessionId)?.connected).toBe(true);
  });
  it('con sala de espera, el anfitrión inicia cuando la otra persona está lista', async () => {
    const lobbyServer = createGameServer(); await lobbyServer.listen(0, '127.0.0.1');
    const address = lobbyServer.transport.server?.address(); if (!address || typeof address === 'string') throw new Error('Sin puerto.');
    const previous = endpoint; endpoint = `ws://127.0.0.1:${address.port}`;
    try {
      const a = await join(undefined, 'Ana', 'office-tower'), b = await join(a.roomId, 'Bruno', 'office-tower');
      const waiting = await waitSnapshot(a, (s) => s.players.length === 2);
      expect(waiting.lobby).toMatchObject({ phase: 'lobby', host: a.sessionId, ready: [] });
      b.send('lobby', { type: 'start' });
      b.send('lobby', { type: 'ready', ready: true });
      const ready = await waitSnapshot(a, (s) => s.lobby?.ready.includes(b.sessionId) === true);
      expect(ready.lobby?.phase).toBe('lobby');
      a.send('lobby', { type: 'start' });
      await waitSnapshot(b, (s) => s.lobby?.phase === 'loading');
    } finally {
      for (const room of rooms.splice(0)) { room.reconnection.enabled = false; await room.leave(); }
      endpoint = previous; await lobbyServer.gracefullyShutdown(false);
    }
  });
});
