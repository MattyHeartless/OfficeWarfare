/** Metros, segundos y radianes. Y arriba; avance local hacia +Z. */
export interface Vec3 { readonly x: number; readonly y: number; readonly z: number }
export type PlayerId = string;
export type MatchPhase = 'WaitingForPlayers' | 'Warmup' | 'Countdown' | 'InProgress' | 'RoundEnded' | 'MatchEnded' | 'Results' | 'Rematch' | 'Disposed';
export type WeaponState = 'Idle' | 'Equipping' | 'Unequipping' | 'Firing' | 'Reloading' | 'Aiming' | 'Sprinting' | 'Empty';
export type GameModeId = 'ffa' | 'rounds-3v3' | 'tdm';
export interface PlayerSnapshot {
  readonly id: PlayerId; readonly position: Vec3; readonly velocity: Vec3;
  readonly yaw: number; readonly pitch: number; readonly health: number;
  readonly alive: boolean; readonly lastProcessedSequence: number;
}
export interface WorldSnapshot {
  readonly tick: number; readonly phase: MatchPhase; readonly players: readonly PlayerSnapshot[];
}
export interface Disposable { dispose(): void }
