import { stepMovement } from '@office/simulation';
import type { MovementState } from '@office/simulation';
import type { PlayerInput } from '@office/protocol';
import { networkConfig } from '@office/game-config';
import type { BoxCollider } from '@office/game-config';
export class MovementPredictor {
  private pending: PlayerInput[] = [];
  state: MovementState;
  nextSequence = 0;
  corrections = 0;
  correctionDistance = 0;
  constructor(state: MovementState, private readonly stepHeight = 0) { this.state = structuredClone(state); }
  reset(state: MovementState, acknowledged: number) { this.state = structuredClone(state); this.pending = []; this.nextSequence = acknowledged + 1; }
  predict(input: PlayerInput, solids: readonly BoxCollider[]): MovementState {
    if (this.pending.length >= networkConfig.maxPendingInputs) return this.state;
    this.pending.push(input); this.nextSequence = input.sequence + 1;
    this.state = stepMovement(this.state, input, solids, this.stepHeight); return this.state;
  }
  reconcile(state: MovementState, acknowledged: number, solids: readonly BoxCollider[]) {
    this.pending = this.pending.filter((input) => input.sequence > acknowledged);
    let replayed = structuredClone(state);
    for (const input of this.pending) replayed = stepMovement(replayed, input, solids, this.stepHeight);
    const a = this.state.position, b = replayed.position;
    this.correctionDistance = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
    if (this.correctionDistance > 0.001) this.corrections++;
    this.state = replayed;
  }
  get pendingCount() { return this.pending.length; }
}
