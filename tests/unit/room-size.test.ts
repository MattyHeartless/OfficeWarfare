import { expect, it } from 'vitest';
import { networkConfig } from '@office/game-config';
import { ffaMaps, huntMaps } from '@office/game-config/ffa';
import { arenaSnapshotSchema } from '@office/protocol';
import { ArenaSimulation } from '../../packages/simulation/src/index';

for (const mapId of [...ffaMaps, ...huntMaps]) it(`caben 32 personas en ${mapId}, antes y después de empezar`, () => {
  const arena = new ArenaSimulation(mapId, 7, true);
  arena.addPlayer('p0', 'P0'); arena.setMaxPlayers('p0', networkConfig.maxPlayers);
  for (let i = 1; i < 31; i++) arena.addPlayer(`p${i}`, `P${i}`);
  for (let i = 1; i < 31; i++) arena.setReady(`p${i}`, true);
  expect(arena.start('p0')).toBe(true);
  // La número 32 llega con la partida en marcha.
  arena.addPlayer('late', 'Tarde');
  expect(arena.players.size).toBe(32);
  expect(() => arena.addPlayer('extra', 'Extra')).toThrow('llena');
  const parsed = arenaSnapshotSchema.shape.players.safeParse(arena.snapshot());
  expect(parsed.success).toBe(true);
});
