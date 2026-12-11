import { expect, it } from 'vitest';
import { Client } from '@colyseus/sdk';
import type { Room } from '@colyseus/sdk';
import { chatConfig, networkConfig, roomConfig } from '@office/game-config';
import { cleanChat, ChatLimiter } from '../../apps/game-server/src/chat';
import { createGameServer } from '../../apps/game-server/src/server';

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const nul = String.fromCharCode(0), rtl = String.fromCharCode(0x202e);

it('limpia el texto del chat', () => {
  expect(cleanChat(`  hola ${nul}  mundo\n`)).toBe('hola mundo');
  expect(cleanChat(`${rtl}atrás`)).toBe('atrás');
  expect(cleanChat(' \t\n ')).toBeNull();
  expect(cleanChat('<b>hola</b>')).toBe('<b>hola</b>');
});

it('deja unos pocos mensajes seguidos y luego uno por intervalo', () => {
  const limiter = new ChatLimiter();
  const first = Array.from({ length: chatConfig.burst + 2 }, () => limiter.allow(1000));
  expect(first.filter(Boolean)).toHaveLength(chatConfig.burst);
  expect(limiter.allow(1000 + chatConfig.minIntervalMs)).toBe(true);
  expect(limiter.allow(1000 + chatConfig.minIntervalMs)).toBe(false);
});

it('reparte el chat a toda la sala con el nombre que puso el servidor y solo en la sala de espera', async () => {
  const server = createGameServer({}); await server.listen(0, '127.0.0.1');
  const address = server.transport.server?.address(); if (!address || typeof address === 'string') throw new Error('Sin puerto.');
  const client = new Client(`ws://127.0.0.1:${address.port}`), rooms: Room[] = [];
  const options = { version: networkConfig.protocolVersion, mode: 'ffa', mapId: 'office-tower', name: 'Ana' };
  const heard = new Map<string, unknown[]>();
  try {
    const a = await client.create(roomConfig.name, options); rooms.push(a);
    const b = await client.joinById(a.roomId, { ...options, name: 'Bruno' }); rooms.push(b);
    for (const room of rooms) {
      heard.set(room.sessionId, []);
      room.onMessage('chat', (message: unknown) => heard.get(room.sessionId)!.push(message));
      room.onMessage('notice', () => undefined); room.onMessage('snapshot', () => undefined);
    }
    a.send('chat', { type: 'chat', text: `  hola ${nul} a todos ` });
    await pause(300);
    expect(heard.get(a.sessionId)).toEqual([{ type: 'chat', id: a.sessionId, name: 'Ana', text: 'hola a todos' }]);
    expect(heard.get(b.sessionId)).toEqual(heard.get(a.sessionId));
    // Mensajes mal formados, con nombre falso, vacíos o demasiado largos no llegan a nadie.
    a.send('chat', { type: 'chat', text: 'x'.repeat(chatConfig.maxLength + 1) });
    a.send('chat', { type: 'chat', text: 'ok', name: 'Falso' });
    a.send('chat', { type: 'chat', text: '   ' });
    await pause(300);
    expect(heard.get(b.sessionId)).toHaveLength(1);
    // Otra sala no oye este chat.
    const other = await client.create(roomConfig.name, { ...options, name: 'Zoe' }); const elsewhere: unknown[] = [];
    other.onMessage('chat', (m: unknown) => elsewhere.push(m)); other.onMessage('snapshot', () => undefined); other.onMessage('notice', () => undefined);
    other.send('chat', { type: 'chat', text: 'solo aquí' }); await pause(300);
    expect(elsewhere).toHaveLength(1); expect(heard.get(b.sessionId)).toHaveLength(1);
    other.reconnection.enabled = false; await other.leave();
    // Una ráfaga larga se corta en el límite.
    heard.get(a.sessionId)!.length = 0;
    for (let i = 0; i < 12; i++) b.send('chat', { type: 'chat', text: `spam ${i}` });
    await pause(400);
    const got = heard.get(a.sessionId)!.length;
    expect(got).toBeGreaterThanOrEqual(1); expect(got).toBeLessThanOrEqual(chatConfig.burst + 1);
    // Con la partida en marcha el chat se ignora.
    b.send('lobby', { type: 'ready', ready: true }); await pause(200);
    a.send('lobby', { type: 'start' }); await pause(400);
    const before = heard.get(b.sessionId)!.length;
    a.send('chat', { type: 'chat', text: 'en partida' }); await pause(300);
    expect(heard.get(b.sessionId)).toHaveLength(before);
  } finally {
    for (const r of rooms) { r.reconnection.enabled = false; if (r.connection.isOpen) await r.leave(); }
    await server.gracefullyShutdown(false);
  }
});
