import type { GameModeId, Vec3 } from '@office/shared';
export const networkConfig = Object.freeze({ protocolVersion: 15, simulationHz: 30, snapshotHz: 15, maxPlayers: 8, maxPendingInputs: 120, maxMessageBytes: 1024, maxMessagesPerSecond: 60, interpolationMs: 100, maxRewindMs: 200 });
export const roomConfig = Object.freeze({
  name: 'corporate-arena', maxInputQueue: 8, reconnectSeconds: 15,
  pingIntervalMs: 1000, joinTimeoutMs: 10000,
  snapshotBufferSize: 32, snapshotTimeoutMs: 3000,
  reconnectMinDelayMs: 300, reconnectMaxDelayMs: 2000,
  reconnectRetries: 20, maxInvalidMessages: 5
});
export const movementConfig = Object.freeze({ walkSpeed: 4.5, sprintSpeed: 7, crouchSpeed: 2.5, acceleration: 28, deceleration: 32, gravity: -24, jumpSpeed: 8, standingHeight: 1.8, crouchingHeight: 1.1, radius: 0.35 });
export const fpsConfig = Object.freeze({
  stepSeconds: 1 / networkConfig.simulationHz, maxFrameSeconds: 0.1, clockToleranceSeconds: 1e-9, groundTolerance: 0.00001,
  eyeInset: 0.16, airControl: 0.35, aimSpeedMultiplier: 0.65,
  aimFovMultiplier: 0.8, cameraResponse: 16, mouseRadians: 0.002,
  minFov: 70, maxFov: 110, minSensitivity: 0.3, maxSensitivity: 3,
  minRenderScale: 0.5, maxRenderScale: 1, bobAmplitude: 0.025, bobFrequency: 9,
  diagnosticsIntervalMs: 250, shadowMapSize: 1024, menuRenderHz: 15
});
export interface ViewSettings { fov: number; sensitivity: number; renderScale: number; headBob: boolean; shadows: boolean }
export const defaultViewSettings: Readonly<ViewSettings> = Object.freeze({ fov: 90, sensitivity: 1, renderScale: 1, headBob: false, shadows: true });
export interface BoxCollider { readonly id: string; readonly min: Vec3; readonly max: Vec3 }
export interface ModeDefinition { readonly id: GameModeId; readonly minPlayers: number; readonly maxPlayers: number; readonly teams: number; readonly durationSeconds: number; readonly scoreLimit: number; readonly roundsToWin: number; readonly respawn: boolean }
export const modes = {
  ffa: { id: 'ffa', minPlayers: 2, maxPlayers: 8, teams: 0, durationSeconds: 300, scoreLimit: 25, roundsToWin: 0, respawn: true },
  'rounds-3v3': { id: 'rounds-3v3', minPlayers: 6, maxPlayers: 6, teams: 2, durationSeconds: 120, scoreLimit: 0, roundsToWin: 5, respawn: false },
  tdm: { id: 'tdm', minPlayers: 2, maxPlayers: 8, teams: 2, durationSeconds: 480, scoreLimit: 60, roundsToWin: 0, respawn: true }
} as const satisfies Record<GameModeId, ModeDefinition>;
export interface WeaponDefinition {
  readonly id: string; readonly name: string;
  readonly category: 'rifle' | 'smg' | 'shotgun' | 'precision' | 'sidearm' | 'grenade';
  readonly model: string; readonly magazineSize: number; readonly reserveAmmo: number;
  readonly damage: number; readonly shotsPerSecond: number; readonly spreadRadians: number;
  readonly accuracy: number; readonly recoil: number; readonly reloadSeconds: number;
  readonly equipSeconds: number; readonly fireType: 'semi' | 'auto' | 'pellets' | 'throw';
  readonly pellets: number; readonly moveSpeedMultiplier: number;
  readonly animations: Readonly<Record<string, string>>; readonly effects: readonly string[];
  readonly sounds: Readonly<Record<string, string>>; readonly icon: string;
}
export interface MapDefinition {
  readonly id: string; readonly name: string; readonly model: string;
  readonly colliders: readonly { readonly min: Vec3; readonly max: Vec3 }[];
  readonly spawns: readonly Vec3[]; readonly bounds: { readonly min: Vec3; readonly max: Vec3 };
  readonly modes: readonly GameModeId[]; readonly maxPlayers: number;
}

/** Balance ficticio del primer ciclo de combate; ticks derivados de simulationHz. */
export interface WeaponStats {
  readonly id: string; readonly name: string; readonly magazineSize: number; readonly reserveAmmo: number; readonly damage: number;
  readonly shotsPerSecond: number; readonly reloadSeconds: number; readonly reloadEmptySeconds: number; readonly equipSeconds: number;
  readonly range: number; readonly fireType: 'semi' | 'auto'; readonly shotVisualSeconds: number; readonly hitMarkerSeconds: number;
}
/** Armas jugables. El orden fija qué tecla elige cada una: 1 pistola, 2 rifle, 3 engrapadora, 4 pistola de rayos, 5 impresora. */
export const weaponStats = {
  'ow-2000': { id: 'ow-2000', name: 'OW-2000', magazineSize: 12, reserveAmmo: 60, damage: 25, shotsPerSecond: 5,
    reloadSeconds: 1.667, reloadEmptySeconds: 1.667, equipSeconds: 0.3, range: 60, fireType: 'semi', shotVisualSeconds: 0.12, hitMarkerSeconds: 0.18 },
  // Rifle automático: más disparos por segundo y menos daño por bala. Los tiempos siguen las animaciones del modelo.
  'ow-m4': { id: 'ow-m4', name: 'OW-M4', magazineSize: 30, reserveAmmo: 120, damage: 20, shotsPerSecond: 10,
    reloadSeconds: 2.2, reloadEmptySeconds: 2.5, equipSeconds: 0.9, range: 80, fireType: 'auto', shotVisualSeconds: 0.12, hitMarkerSeconds: 0.18 },
  // Armas de oficina (3, 4 y 5). Los tiempos de recarga y de sacar el arma salen de las animaciones de cada modelo.
  'ow-engrapadora': { id: 'ow-engrapadora', name: 'OW-ENGRAPADORA', magazineSize: 20, reserveAmmo: 100, damage: 30, shotsPerSecond: 3.5,
    reloadSeconds: 1.2, reloadEmptySeconds: 1.3, equipSeconds: 0.43, range: 50, fireType: 'semi', shotVisualSeconds: 0.12, hitMarkerSeconds: 0.18 },
  'ow-rayo': { id: 'ow-rayo', name: 'OW-RAYO', magazineSize: 18, reserveAmmo: 90, damage: 22, shotsPerSecond: 6,
    reloadSeconds: 1.33, reloadEmptySeconds: 1.17, equipSeconds: 0.5, range: 70, fireType: 'semi', shotVisualSeconds: 0.12, hitMarkerSeconds: 0.18 },
  // Subfusil automático: más disparos, menos daño por hoja y menos alcance.
  'ow-impresora': { id: 'ow-impresora', name: 'OW-IMPRESORA', magazineSize: 40, reserveAmmo: 160, damage: 14, shotsPerSecond: 8,
    reloadSeconds: 1.33, reloadEmptySeconds: 1.53, equipSeconds: 0.5, range: 45, fireType: 'auto', shotVisualSeconds: 0.12, hitMarkerSeconds: 0.18 }
} as const satisfies Record<string, WeaponStats>;
export type WeaponId = keyof typeof weaponStats;
export const weaponSlots = ['ow-2000', 'ow-m4', 'ow-engrapadora', 'ow-rayo', 'ow-impresora'] as const satisfies readonly WeaponId[];
export const initialWeaponId: WeaponId = 'ow-2000';
/** Taza granada: se lanza con G, rebota, explota en café y se recarga con el tiempo. */
export const grenadeConfig = Object.freeze({
  cooldownSeconds: 20, releaseSeconds: 0.33, fuseSeconds: 2, throwSpeed: 13, throwLift: 0.14, inheritVelocity: 0.5,
  gravity: -12, radius: 0.08, restitution: 0.45, friction: 0.75,
  blastRadius: 5, maxDamage: 120, minDamage: 15, selfDamageFactor: 0.5, lingerSeconds: 2, maxActive: 16
});
/** Chaleco antibalas: armadura extra que se come el daño antes que la vida. Aparece en el piso, flotando, y reaparece solo. */
export const vestConfig = Object.freeze({ armor: 50, pickupRadius: 1.3, respawnSeconds: 30, spinSecondsPerTurn: 3, hoverHeight: 0.9 });
/**
 * Recogibles del piso. `maxActive` = cuántos hay a la vez en el mapa (el resto de los puntos queda vacío y rota).
 * vest: da `amount` de armadura. medkit: cura `amount` de vida. mug: +1 taza (tope `cap`, y +1 sola cada `rechargeSeconds`).
 */
export type PickupKind = 'vest' | 'mug' | 'medkit';
export const pickupConfig = Object.freeze({
  vest: { amount: vestConfig.armor, maxActive: 4, respawnSeconds: 30, pickupRadius: 1.3 },
  medkit: { amount: 50, maxActive: 3, respawnSeconds: 25, pickupRadius: 1.3 },
  mug: { amount: 1, maxActive: 3, respawnSeconds: 20, pickupRadius: 1.2, cap: 4, rechargeSeconds: 20 },
  spinSecondsPerTurn: 3, hoverHeight: 0.9
});
/** Tras estos segundos sin recibir daño, la vida (no el chaleco) sube sola, de a poco. */
export const regenConfig = Object.freeze({ delaySeconds: 8, healthPerSecond: 5 });
export const combatConfig = Object.freeze({ maxHealth: 100, maxArmor: vestConfig.armor, respawnSeconds: 3, spawnProtectionSeconds: 1, weapon: weaponStats['ow-2000'], weapons: weaponStats });
