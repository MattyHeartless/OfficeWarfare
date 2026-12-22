import { movePlayer, rideMove, isStunned, stumbleInput } from '@office/simulation';
import type { MovementState } from '@office/simulation';
import type { ArenaPlayer, HuntState, PlayerInput } from '@office/protocol';
import { networkConfig } from '@office/game-config';
import type { BoxCollider } from '@office/game-config';
import type { WaterVolume } from '@office/game-config/maps';
export class MovementPredictor {
  private pending: PlayerInput[] = [];
  state: MovementState;
  nextSequence = 0;
  corrections = 0;
  correctionDistance = 0;
  /** Disfraz y fase actuales: cambian el tamaño y la velocidad igual que en el servidor. */
  rule: { player: Pick<ArenaPlayer, 'role' | 'disguise'>; phase: HuntState['phase'] | undefined } = { player: {}, phase: undefined };
  /** `ride` = altura de la cabina si va dentro de ella: se mueve dentro, sin chocar con el edificio. */
  private move(state: MovementState, rawInput: PlayerInput, solids: readonly BoxCollider[], ride?: number) { const input = isStunned(this.stun, rawInput.sequence) ? stumbleInput(rawInput, this.stun!.seed) : rawInput; return ride !== undefined ? rideMove(this.rule.player, this.rule.phase, state, input, ride, this.liftInterior) : movePlayer(this.rule.player, this.rule.phase, state, input, solids, this.stepHeight, this.water, this.tiring); }
  /** Aturdimiento que mandó el servidor: mientras dura, las entradas se cambian por los mismos pasos al azar que usa el servidor. */
  stun: ArenaPlayer['stun'];
  /** Stamina (solo «Corre por tu nómina»): igual que en el servidor. */
  tiring = false;
  /** Albercas del mapa actual. */
  water: readonly WaterVolume[] = [];
  /** Interior de la cabina del mapa (si tiene elevador). */
  liftInterior: readonly [number, number, number, number] | undefined;
  constructor(state: MovementState, public stepHeight = 0) { this.state = structuredClone(state); }
  reset(state: MovementState, acknowledged: number) { this.state = structuredClone(state); this.pending = []; this.nextSequence = acknowledged + 1; }
  /** Pilotando: se copia lo del servidor sin rebobinar los números de entrada. */
  follow(state: MovementState) { this.state = structuredClone(state); this.pending = []; }
  predict(input: PlayerInput, solids: readonly BoxCollider[], ride?: number): MovementState {
    if (this.pending.length >= networkConfig.maxPendingInputs) return this.state;
    this.pending.push(input); this.nextSequence = input.sequence + 1;
    this.state = this.move(this.state, input, solids, ride); return this.state;
  }
  reconcile(state: MovementState, acknowledged: number, solids: readonly BoxCollider[], ride?: number) {
    this.pending = this.pending.filter((input) => input.sequence > acknowledged);
    let replayed = structuredClone(state);
    for (const input of this.pending) replayed = this.move(replayed, input, solids, ride);
    const a = this.state.position, b = replayed.position;
    this.correctionDistance = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
    if (this.correctionDistance > 0.001) this.corrections++;
    this.state = replayed;
  }
  get pendingCount() { return this.pending.length; }
}
