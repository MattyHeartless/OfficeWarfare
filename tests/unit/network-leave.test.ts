import { describe, expect, it, vi } from 'vitest';
import { createMovementState } from '../../packages/simulation/src/index';
import { maps } from '@office/game-config/maps';
import { NetworkManager } from '../../apps/client/src/network/network-manager';

type Handler = (payload?: unknown) => void;
const fake = vi.hoisted(() => ({ handlers: new Map<string, (payload?: unknown) => void>(), closed: [] as number[] }));

vi.mock('../../packages/protocol/src/index', async (original) => ({ ...await original<typeof import('../../packages/protocol/src/index')>(), arenaSnapshotSchema: { safeParse: (data: unknown) => ({ success: true, data }) } }));
vi.mock('../../apps/client/node_modules/@colyseus/sdk/build/index.mjs', () => ({
  CloseCode: { MAY_TRY_RECONNECT: 4010 },
  Client: class {
    reconnect() {
      const on = (name: string) => (handler: Handler) => { fake.handlers.set(name, handler); };
      return Promise.resolve({
        roomId: 'sala', sessionId: 'yo', reconnectionToken: 'token', reconnection: {}, connection: { isOpen: true, close: (code: number) => { fake.closed.push(code); } },
        onMessage: (type: string, handler: Handler) => { fake.handlers.set(type, handler); }, onDrop: on('drop'), onReconnect: on('reconnect'), onError: on('error'), onLeave: on('left'), send() {}, leave: () => Promise.resolve(),
      });
    }
  },
}));

async function connected() {
  fake.handlers.clear(); fake.closed.length = 0;
  const saved = new Map<string, string>();
  vi.stubGlobal('location', { protocol: 'http:', host: 'localhost' });
  vi.stubGlobal('sessionStorage', { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => saved.set(key, value), removeItem: (key: string) => saved.delete(key) });
  const phases: string[] = [];
  const manager = new NetworkManager((status) => phases.push(status.phase), () => {});
  saved.set('office-warfare.reconnection.ffa', JSON.stringify({ endpoint: 'ws://localhost/game', token: 'token' }));
  const snapshot = { tick: 1, mapId: 'corporate-floor-practice', lobby: { phase: 'lobby' }, metrics: {}, mapState: { lift: { riders: [] } },
    players: [{ id: 'yo', name: 'Yo', connected: true, state: createMovementState(maps['corporate-floor-practice'].spawn), lastProcessedSequence: 0, stun: 0, combat: { alive: true, eliminations: 0, deaths: 0 } }] };

  const entering = manager.restore();
  await vi.waitFor(() => expect(fake.handlers.has('snapshot')).toBe(true));
  fake.handlers.get('snapshot')!(snapshot);
  await entering;
  expect(phases.at(-1)).toBe('connected');
  return { manager, phases, snapshot };
}

describe('Salir de la sala', () => {
  it('un aviso de la sala que llega tarde no te regresa a ella', async () => {
    const { manager, phases, snapshot } = await connected();
    const leaving = manager.leave();
    fake.handlers.get('snapshot')!({ ...snapshot, tick: 2 });
    fake.handlers.get('drop')!();
    await leaving;
    expect(phases.at(-1)).toBe('local');
    vi.unstubAllGlobals();
  });
});

describe('Sala sin mandar datos', () => {
  it('no corta por una traba del juego, y si de veras no llega nada cierra pidiendo reintento', async () => {
    const { manager } = await connected();
    const start = performance.now();
    manager.update(start);
    // El juego estuvo 8 s sin dar vueltas: no es un corte.
    manager.update(start + 8000);
    expect(fake.closed).toEqual([]);
    // Ahora sí sigue dando vueltas y la sala no manda nada.
    for (let t = 8500; t <= 11_500; t += 500) manager.update(start + t);
    expect(fake.closed).toEqual([4010]);
    vi.unstubAllGlobals();
  });
});
