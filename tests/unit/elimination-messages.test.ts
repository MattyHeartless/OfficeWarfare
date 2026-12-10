import { expect, it } from 'vitest';
import { ArenaSimulation } from '../../packages/simulation/src/index';
import { personalElimination, eliminationFeed } from '../../apps/client/src/game/elimination-messages';
import { combatStateSchema, inputSchema, neutralInput } from '@office/protocol';
import { networkConfig } from '@office/game-config';

it('conserva el nombre confirmado aunque el atacante salga o cambie su nombre', () => {
  const sim = new ArenaSimulation(), p = sim.addPlayer('victim', 'Ana'), attacker = sim.addPlayer('attacker', 'NOXHI');
  p.combat.alive = false; p.combat.lastElimination = { tick: 30, byId: attacker.id, byName: attacker.name, cause: 'shot' };
  attacker.name = 'Otro nombre'; sim.removePlayer(attacker.id);
  expect(personalElimination(p, 31)).toBe('NOXHI te sacó de la junta');
  expect(eliminationFeed(p)).toBe('NOXHI sacó de la junta a Ana');
});
it('no inventa un atacante, diferencia la propia taza y retira el aviso tras reaparecer', () => {
  const p = new ArenaSimulation().addPlayer('a', 'Ana');
  expect(personalElimination(p, 0)).toBe('');
  p.combat.lastElimination = { tick: 30, byId: p.id, byName: p.name, cause: 'grenade' }; p.combat.alive = false;
  expect(personalElimination(p, 300)).toBe('Tu propia taza te sacó de la junta');
  p.combat.alive = true;
  expect(personalElimination(p, 31)).toBe('Tu propia taza te sacó de la junta');
  expect(personalElimination(p, 30 + 6 * networkConfig.simulationHz)).toBe('');
});
it('valida el resultado y rechaza que un cliente envíe quién lo eliminó', () => {
  const p = new ArenaSimulation().addPlayer('a', 'Ana');
  expect(combatStateSchema.safeParse({ ...p.combat, lastElimination: { tick: 0, byId: 'b', byName: '<script>', cause: 'shot' } }).success).toBe(false);
  expect(inputSchema.safeParse({ ...neutralInput(0), lastElimination: { tick: 0, byId: 'b', byName: 'NOXHI', cause: 'shot' } }).success).toBe(false);
});
it('dice con qué arma te sacaron, y con una taza si fue la granada', () => {
  const p = new ArenaSimulation().addPlayer('a', 'Ana'); p.combat.alive = false;
  p.combat.lastElimination = { tick: 30, byId: 'b', byName: 'NOXHI', cause: 'shot', weapon: 'ow-teclado' };
  expect(personalElimination(p, 31)).toBe('NOXHI te sacó de la junta con el teclado');
  expect(eliminationFeed(p)).toBe('NOXHI sacó de la junta a Ana con el teclado');
  p.combat.lastElimination = { tick: 30, byId: 'b', byName: 'NOXHI', cause: 'grenade' };
  expect(personalElimination(p, 31)).toBe('NOXHI te sacó de la junta con una taza');
  p.combat.lastElimination = { tick: 30, byId: 'b', byName: 'NOXHI', cause: 'shot', weapon: 'ow-m4' };
  expect(personalElimination(p, 31)).toBe('NOXHI te sacó de la junta con la M4');
});
