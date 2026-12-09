import { createConnection, createServer } from 'node:net';
import { expect, it } from 'vitest';
import { createGameServer } from '../../apps/game-server/src/server.js';
it('abre un puerto local y lo libera al cerrar Colyseus', async () => {
  const server = createGameServer();
  await server.listen(0, '127.0.0.1');
  const address = server.transport.server?.address();
  try {
    if (!address || typeof address === 'string') throw new Error('No se obtuvo el puerto del transporte.');
    await new Promise<void>((resolve, reject) => {
      const socket = createConnection({ port: address.port, host: '127.0.0.1' });
      socket.once('connect', () => { socket.end(); resolve(); });
      socket.once('error', reject);
    });
    expect(address.port).toBeGreaterThan(0);
  } finally { await server.gracefullyShutdown(false); }
  if (!address || typeof address === 'string') throw new Error('No se obtuvo el puerto del transporte.');
  await new Promise<void>((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(address.port, '127.0.0.1', () => {
      probe.close((error) => error ? reject(error) : resolve());
    });
  });
}, 10000);
