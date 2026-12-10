import { describe, expect, it } from 'vitest';
import { ArenaSimulation } from '../../packages/simulation/src/index';
import { meleeWeapons, weaponCategory } from '@office/game-config';

function room() {
  const s = new ArenaSimulation('office-tower', 1, true);
  s.addPlayer('a', 'Ana'); s.addPlayer('b', 'Bruno'); return s;
}
describe('Solo cuerpo a cuerpo', () => {
  it('el equipo de golpe no trae armas de fuego', () => {
    expect(meleeWeapons.length).toBeGreaterThan(0);
    expect(meleeWeapons.every((id) => weaponCategory(id) === 'melee')).toBe(true);
  });
  it('solo quien creó la sala lo cambia, y todos quedan con las armas de golpe aunque no las hayan comprado', () => {
    const s = room();
    s.setOwned('b', ['ow-2000']); s.setOwned('a', ['ow-2000', 'ow-m4']);
    s.setFfaSettings('b', { meleeOnly: true });
    expect(s.lobby!.ffa!.settings.meleeOnly).toBe(false);
    s.setFfaSettings('a', { meleeOnly: true });
    expect(s.lobby!.ffa!.settings.meleeOnly).toBe(true);
    expect(s.players.get('a')!.loadout).toEqual(meleeWeapons);
    expect(s.players.get('b')!.loadout).toEqual(meleeWeapons);
  });
  it('no deja armar otro equipo y quien entra después también lo recibe', () => {
    const s = room();
    s.setFfaSettings('a', { meleeOnly: true });
    s.setLoadout('b', ['ow-2000', 'ow-m4']);
    expect(s.players.get('b')!.loadout).toEqual(meleeWeapons);
    const late = s.addPlayer('c', 'Carla');
    expect(late.loadout).toEqual(meleeWeapons);
  });
  it('al apagarlo cada quien recupera el equipo que había elegido', () => {
    const s = room();
    s.setOwned('a', ['ow-2000', 'ow-m4']); s.setOwned('b', ['ow-2000']);
    s.setLoadout('a', ['ow-m4']);
    s.setFfaSettings('a', { meleeOnly: true });
    s.setLoadout('a', ['ow-2000']);
    s.setFfaSettings('a', { meleeOnly: false });
    expect(s.players.get('a')!.loadout).toEqual(['ow-2000']);
    expect(s.players.get('b')!.loadout).toEqual(['ow-2000']);
  });
});
