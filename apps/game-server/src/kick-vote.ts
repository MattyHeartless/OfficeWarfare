import { kickConfig } from '@office/game-config';

export type KickOutcome = 'kicked' | 'rejected' | 'expired' | 'cancelled';
export interface KickPollState { targetId: string; targetName: string; byId: string; byName: string; endsAt: number; votes: Map<string, boolean> }
export type KickStart = 'started' | 'busy' | 'cooldown' | 'bad-target' | 'too-few';

/**
 * La cuenta de una votación para expulsar. No sabe de salas ni de conexiones: recibe quiénes pueden votar
 * (los conectados, sin contar a quien se quiere expulsar) y devuelve qué pasó.
 */
export class KickVote {
  poll: KickPollState | null = null;
  private cooldownUntil = 0;
  /** Mayoría simple de quienes pueden votar: con 2, los 2; con 3, 2; con 4, 3. */
  static needed(voters: number) { return Math.floor(voters / 2) + 1; }
  start(by: { id: string; name: string }, target: { id: string; name: string }, voters: readonly string[], now: number): KickStart {
    if (this.poll) return 'busy';
    if (now < this.cooldownUntil) return 'cooldown';
    if (target.id === by.id || !voters.includes(by.id)) return 'bad-target';
    // Quien propone ya vota que sí.
    this.poll = { targetId: target.id, targetName: target.name, byId: by.id, byName: by.name, endsAt: now + kickConfig.voteSeconds * 1000, votes: new Map([[by.id, true]]) };
    return 'started';
  }
  /** Un voto; solo cuenta uno por persona, de quien puede votar, y no se cambia. */
  vote(id: string, yes: boolean, voters: readonly string[]) {
    if (!this.poll || !voters.includes(id) || this.poll.votes.has(id)) return false;
    this.poll.votes.set(id, yes); return true;
  }
  tally(voters: readonly string[]) {
    let yes = 0, no = 0;
    if (this.poll) for (const [id, vote] of this.poll.votes) if (voters.includes(id)) { if (vote) yes++; else no++; }
    return { yes, no, needed: KickVote.needed(voters.length) };
  }
  /** Revisa si ya hay resultado; si lo hay, cierra la votación. */
  verdict(voters: readonly string[], now: number): KickOutcome | null {
    if (!this.poll) return null;
    const { yes, no, needed } = this.tally(voters);
    let outcome: KickOutcome | null = null;
    if (yes >= needed) outcome = 'kicked';
    else if (yes + (voters.length - yes - no) < needed) outcome = 'rejected';
    else if (now >= this.poll.endsAt) outcome = 'expired';
    if (outcome) this.close(outcome, now);
    return outcome;
  }
  close(outcome: KickOutcome | 'cancelled', now: number) {
    this.poll = null;
    if (outcome === 'rejected' || outcome === 'expired') this.cooldownUntil = now + kickConfig.cooldownSeconds * 1000;
  }
}
