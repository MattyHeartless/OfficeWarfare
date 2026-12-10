import { describe, expect, it } from 'vitest';
import { kickConfig } from '@office/game-config';
import { kickMessageSchema } from '@office/protocol';
import { KickVote } from '../../apps/game-server/src/kick-vote';

const by = { id: 'host', name: 'Ana' }, target = { id: 'x', name: 'Beto' };
const ids = (...n: string[]) => n;

describe('Votación para expulsar', () => {
  it('mayoría simple de quienes pueden votar', () => {
    expect([1, 2, 3, 4, 5, 7].map(KickVote.needed)).toEqual([1, 2, 2, 3, 3, 4]);
  });
  it('quien propone ya vota que sí; con dos personas (él y el expulsado) pasa al instante', () => {
    const v = new KickVote();
    expect(v.start(by, target, ids('host'), 0)).toBe('started');
    expect(v.verdict(ids('host'), 0)).toBe('kicked');
    expect(v.poll).toBeNull();
  });
  it('con tres votantes hace falta un sí más, y un solo no ya no lo tumba', () => {
    const v = new KickVote(), voters = ids('host', 'a', 'b');
    v.start(by, target, voters, 0);
    expect(v.verdict(voters, 0)).toBeNull();
    v.vote('a', false, voters);
    expect(v.verdict(voters, 0)).toBeNull();
    v.vote('b', true, voters);
    expect(v.verdict(voters, 0)).toBe('kicked');
  });
  it('se rechaza en cuanto ya no alcanzan los votos, y espera un rato para proponer otra', () => {
    const v = new KickVote(), voters = ids('host', 'a', 'b');
    v.start(by, target, voters, 0);
    v.vote('a', false, voters); v.vote('b', false, voters);
    expect(v.verdict(voters, 1000)).toBe('rejected');
    expect(v.start(by, target, voters, 2000)).toBe('cooldown');
    expect(v.start(by, target, voters, kickConfig.cooldownSeconds * 1000 + 2000)).toBe('started');
  });
  it('si se acaba el tiempo sin mayoría, no pasa', () => {
    const v = new KickVote(), voters = ids('host', 'a', 'b', 'c');
    v.start(by, target, voters, 0);
    expect(v.verdict(voters, kickConfig.voteSeconds * 1000 - 1)).toBeNull();
    expect(v.verdict(voters, kickConfig.voteSeconds * 1000)).toBe('expired');
  });
  it('un voto por persona, solo de quien puede votar; no se puede votar al expulsado ni cambiar el voto', () => {
    const v = new KickVote(), voters = ids('host', 'a', 'b');
    v.start(by, target, voters, 0);
    expect(v.vote('x', true, voters)).toBe(false);
    expect(v.vote('host', false, voters)).toBe(false);
    expect(v.vote('a', false, voters)).toBe(true);
    expect(v.vote('a', true, voters)).toBe(false);
    expect(v.tally(voters)).toEqual({ yes: 1, no: 1, needed: 2 });
  });
  it('si alguien se va, los que quedan deciden con los votantes que hay', () => {
    const v = new KickVote();
    v.start(by, target, ids('host', 'a', 'b'), 0);
    expect(v.verdict(ids('host', 'a'), 0)).toBeNull();
    expect(v.verdict(ids('host'), 0)).toBe('kicked');
  });
  it('no deja proponer expulsarse a uno mismo ni con una votación abierta', () => {
    const v = new KickVote();
    expect(v.start(by, by, ids('host', 'a'), 0)).toBe('bad-target');
    expect(v.start(by, target, ids('host', 'a'), 0)).toBe('started');
    expect(v.start(by, { id: 'a', name: 'Chema' }, ids('host', 'x'), 0)).toBe('busy');
  });
  it('el cliente solo manda a quién proponer o su voto, nada más', () => {
    expect(kickMessageSchema.safeParse({ type: 'start', targetId: 'x' }).success).toBe(true);
    expect(kickMessageSchema.safeParse({ type: 'vote', yes: true }).success).toBe(true);
    expect(kickMessageSchema.safeParse({ type: 'vote', yes: true, extra: 1 }).success).toBe(false);
    expect(kickMessageSchema.safeParse({ type: 'kick', targetId: 'x' }).success).toBe(false);
  });
});
