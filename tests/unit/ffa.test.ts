import { describe, expect, it } from 'vitest';
import { ArenaSimulation, createMovementState } from '../../packages/simulation/src/index';
import { ffaSettingsSchema, lobbyMessageSchema, neutralInput } from '@office/protocol';
import { networkConfig } from '@office/game-config';
import { ffaConfig } from '@office/game-config/ffa';

const step = (s: ArenaSimulation, n = 1) => { for (let i = 0; i < n; i++) s.step(new Map()); };
function room() {
  const s = new ArenaSimulation('office-tower', 1, true);
  s.addPlayer('a', 'Ana'); s.addPlayer('b', 'Bruno'); return s;
}
function load(s: ArenaSimulation) {
  s.setReady('b', true); expect(s.start('a')).toBe(true);
  const f = s.lobby!.ffa!;
  s.loaded('a', f.settings.mapId, f.revision); s.loaded('b', f.settings.mapId, f.revision);
  step(s); expect(s.lobby!.phase).toBe('countdown');
  step(s, ffaConfig.countdownSeconds * networkConfig.simulationHz);
  expect(s.lobby!.phase).toBe('playing');
}
describe('Todos contra todos', () => {
  it('valida ajustes y rechaza puntuación, mapas de otro modo y límites desactivados', () => {
    expect(ffaSettingsSchema.safeParse({ mapId: 'office-tower', durationSeconds: 300, eliminationLimit: 25, meleeOnly: false, bots: 0 }).success).toBe(true);
    for (const settings of [{ mapId: 'office-tower-props', durationSeconds: 300, eliminationLimit: 25, meleeOnly: false }, { mapId: 'office-tower', durationSeconds: 0, eliminationLimit: 25, meleeOnly: false }, { mapId: 'office-tower', durationSeconds: 300, eliminationLimit: -1, meleeOnly: false }]) expect(ffaSettingsSchema.safeParse(settings).success).toBe(false);
    expect(lobbyMessageSchema.safeParse({ type: 'loaded', mapId: 'office-tower', revision: 1, score: 99 }).success).toBe(false);
  });
  it('solo el administrador configura, quita los listos y conserva el grupo al cambiar de mapa', () => {
    const s = room(), settings = { mapId: 'corporate-floor-practice' as const, durationSeconds: 180, eliminationLimit: 10 };
    s.setReady('b', true); s.setFfaSettings('b', settings); expect(s.lobby!.ffa!.settings.mapId).toBe('office-tower');
    s.setFfaSettings('a', settings); expect(s.lobby!.ready).toEqual([]); expect(s.start('a')).toBe(false);
    load(s); expect(s.map.id).toBe(settings.mapId); expect([...s.players.keys()]).toEqual(['a', 'b']);
    s.setFfaSettings('a', { ...settings, eliminationLimit: 100 }); expect(s.lobby!.ffa!.settings.eliminationLimit).toBe(10);
  });
  it('conserva cada ajuste cuando llegan cambios seguidos antes de recibir la respuesta', () => {
    const s = room();
    s.setFfaSettings('a', { mapId: 'corporate-floor-practice' }); s.setFfaSettings('a', { durationSeconds: 180 }); s.setFfaSettings('a', { eliminationLimit: 10 });
    expect(s.lobby!.ffa!.settings).toEqual({ mapId: 'corporate-floor-practice', durationSeconds: 180, eliminationLimit: 10, meleeOnly: false, bots: 0 });
    expect(lobbyMessageSchema.safeParse({ type: 'ffa-settings', settings: {} }).success).toBe(false);
  });
  it('espera confirmaciones del mapa y revisión correctos, bloquea daño y movimiento antes del inicio', () => {
    const s = room(); s.setReady('b', true); s.start('a'); const f = s.lobby!.ffa!;
    const before = structuredClone(s.players.get('a')!);
    s.loaded('a', 'corporate-floor-practice', f.revision); s.loaded('b', 'office-tower', f.revision - 1); step(s);
    expect(s.lobby!.phase).toBe('loading');
    s.loaded('a', 'office-tower', f.revision); s.loaded('a', 'office-tower', f.revision); step(s);
    expect(f.loaded).toEqual(['a']);
    s.loaded('b', 'office-tower', f.revision); step(s);
    s.step(new Map([['a', { ...neutralInput(0), fire: true, moveZ: 1, grenade: true }]]));
    expect(s.players.get('a')!.combat.shots).toBe(0); expect(s.players.get('a')!.state.position).toEqual(before.state.position);
    // Se puede entrar con la partida preparándose.
    s.addPlayer('c', 'Caro'); expect(s.players.size).toBe(3);
  });
  it('termina por tiempo con empate y conserva resultados aunque lleguen más entradas', () => {
    const s = room(); load(s); s.players.get('a')!.combat.eliminations = 2; s.players.get('b')!.combat.eliminations = 2;
    s.tick = s.lobby!.ffa!.endsTick - 1; step(s);
    expect(s.lobby!.ffa!.result).toMatchObject({ reason: 'time', winners: ['a', 'b'] });
    const result = structuredClone(s.lobby!.ffa!.result); step(s, 10); expect(s.lobby!.ffa!.result).toEqual(result);
    expect(s.lobby!.phase).toBe('results');
  });
  it('una eliminación real llega al límite y la víctima no vuelve a aparecer tras los resultados', () => {
    const s = room(); s.setFfaSettings('a', { mapId: 'corporate-floor-practice', durationSeconds: 300, eliminationLimit: 10 }); load(s);
    const a = s.players.get('a')!, b = s.players.get('b')!;
    a.state = createMovementState({ x: 0, y: 0, z: -11 }); b.state = createMovementState({ x: 2, y: 0, z: -11 });
    a.combat.eliminations = 9; a.combat.readyTick = 0; b.combat.protectedUntilTick = 0; b.combat.health = 25;
    s.step(new Map([['a', { ...neutralInput(0, Math.PI / 2), fire: true }]]));
    expect(s.lobby!.ffa!.result).toMatchObject({ reason: 'limit', winners: ['a'] });
    expect(a.combat.eliminations).toBe(10); expect(b.combat.deaths).toBe(1); step(s, 200); expect(b.combat.alive).toBe(false);
  });
  it('al vencer el tiempo no admite un disparo del mismo paso', () => {
    const s = room(); load(s); const a = s.players.get('a')!; a.combat.readyTick = 0;
    s.tick = s.lobby!.ffa!.endsTick - 1;
    s.step(new Map([['a', { ...neutralInput(0), fire: true }]]));
    expect(a.combat.shots).toBe(0); expect(s.lobby!.ffa!.result!.reason).toBe('time');
  });
  it('la reserva de reconexión evita un final prematuro y al vencer cierra sin ganador', () => {
    const s = room(); load(s); s.setConnected('a', false); step(s); expect(s.lobby!.phase).toBe('playing');
    s.setConnected('a', true); expect(s.lobby!.host).toBe('a'); s.removePlayer('a'); step(s);
    expect(s.lobby!.host).toBe('b'); expect(s.lobby!.ffa!.result).toMatchObject({ reason: 'players', winners: [] });
    expect(s.lobby!.ffa!.result!.ranking).toHaveLength(2);
  });
  it('si alguien pierde conexión durante la cuenta vuelve a esperar la carga', () => {
    const s = room(); s.setReady('b', true); s.start('a'); const f = s.lobby!.ffa!;
    s.loaded('a', f.settings.mapId, f.revision); s.loaded('b', f.settings.mapId, f.revision); step(s);
    s.setConnected('b', false); step(s); expect(s.lobby!.phase).toBe('loading');
    s.setConnected('b', true); step(s); expect(s.lobby!.phase).toBe('loading');
    s.loaded('b', f.settings.mapId, f.revision); step(s); expect(s.lobby!.phase).toBe('countdown');
  });
  it('cierra la carga que vence y la revancha limpia el mapa, inventario y puntuaciones', () => {
    const s = room(); s.setReady('b', true); s.start('a'); const f = s.lobby!.ffa!;
    s.tick = f.deadlineTick - 1; step(s); expect(f.result!.reason).toBe('loading');
    s.again('b'); expect(s.lobby!.phase).toBe('results'); s.again('a'); expect(s.lobby!.phase).toBe('lobby');
    s.players.get('a')!.combat.eliminations = 5; s.environment.state.doors[0]!.open = true;
    const revision = f.revision; load(s); expect(f.revision).toBe(revision + 1);
    expect(s.environment.state.doors[0]!.open).toBe(false); expect(s.players.get('a')!.combat.eliminations).toBe(0);
    expect(f.result).toBeNull();
  });
});
