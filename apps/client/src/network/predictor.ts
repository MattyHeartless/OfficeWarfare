import { movePlayer } from '@office/simulation';
import type { MovementState } from '@office/simulation';
import type { ArenaPlayer, HuntState, PlayerInput } from '@office/protocol';
import { networkConfig } from '@office/game-config';
import type { BoxCollider } from '@office/game-config';
export class MovementPredictor {
  private pending: PlayerInput[] = [];
  state: MovementState;
  nextSequence = 0;
  corrections = 0;
  correctionDistance = 0;
  /** Disfraz y fase actuales: cambian el tamaño y la velocidad igual que en el servidor. */
  rule: { player: Pick<ArenaPlayer, 'role' | 'disguise'>; phase: HuntState['phase'] | undefined } = { player: {}, phase: undefined };
  private move(state: MovementState, input: PlayerInput, solids: readonly BoxCollider[]) { return movePlayer(this.rule.player, this.rule.phase, state, input, solids, this.stepHeight); }
  constructor(state: MovementState, private readonly stepHeight = 0) { this.state = structuredClone(state); }
  reset(state: MovementState, acknowledged: number) { this.state = structuredClone(state); this.pending = []; this.nextSequence = acknowledged + 1; }
  predict(input: PlayerInput, solids: readonly BoxCollider[]): MovementState {
    if (this.pending.length >= networkConfig.maxPendingInputs) return this.state;
    this.pending.push(input); this.nextSequence = input.sequence + 1;
    this.state = this.move(this.state, input, solids); return this.state;
  }
  reconcile(state: MovementState, acknowledged: number, solids: readonly BoxCollider[]) {
    this.pending = this.pending.filter((input) => input.sequence > acknowledged);
    let replayed = structuredClone(state);
    for (const input of this.pending) replayed = this.move(replayed, input, solids);
    const a = this.state.position, b = replayed.position;
    this.correctionDistance = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
    if (this.correctionDistance > 0.001) this.corrections++;
    this.state = replayed;
  }
  get pendingCount() { return this.pending.length; }
}
