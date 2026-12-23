import type { GameModeId, Vec3 } from '@office/shared';
export const networkConfig = Object.freeze({ protocolVersion: 43, simulationHz: 30, snapshotHz: 15, maxInterpolationMs: 200, extrapolationMs: 100, maxPlayers: 32, /* personas (32) + bots (15) que puede tener una partida a la vez */ maxParticipants: 47, defaultPlayers: 8, maxPendingInputs: 120, maxMessageBytes: 1024, maxMessagesPerSecond: 60, interpolationMs: 100, maxRewindMs: 200 });
/** Medidor de conexión: desde cuándo se pone amarillo o rojo (ida y vuelta, colchón del suavizado y silencio del servidor). */
export const connectionConfig = Object.freeze({ fairPingMs: 100, badPingMs: 180, fairCushionMs: 135, badCushionMs: 180, silenceMs: 600 });
/** Chat de la sala de espera: texto corto y sin formato. Lo limpia y limita el servidor. */
/** Expulsar por votación: quien creó la sala propone y los demás votan; pasa con mayoría de los votantes (sin contar al expulsado). */
export const kickConfig = Object.freeze({ voteSeconds: 20, cooldownSeconds: 30, banSeconds: 600 });
export const chatConfig = Object.freeze({ maxLength: 140, history: 50, minIntervalMs: 10000, burst: 1 });
/** Cupos que puede elegir quien creó la sala. */
export const roomSizeChoices = [2, 4, 6, 8, 12, 16, 20, 24, 32] as const;
export const roomConfig = Object.freeze({
  name: 'corporate-arena', maxInputQueue: 8, reconnectSeconds: 15,
  pingIntervalMs: 1000, joinTimeoutMs: 10000,
  snapshotBufferSize: 32, snapshotTimeoutMs: 3000, stallMs: 1000,
  reconnectMinDelayMs: 300, reconnectMaxDelayMs: 2000,
  reconnectRetries: 20, maxInvalidMessages: 5
});
/** Nado y buceo. Las profundidades se miden desde la superficie hasta los pies. */
export const waterConfig = Object.freeze({
  // Con más de `swimDepth` se nada; flotando los ojos quedan apenas fuera del agua.
  swimDepth: 1.2, floatDepth: 1.35, swimSpeed: 3, swimSprintSpeed: 4.2, verticalSpeed: 2.4,
  // Caminando con el agua hasta aquí se pierde esta fracción de velocidad.
  wadeDepth: 1.1, wadeSlow: 0.4,
  // Al nadar se sube un escalón más alto; y con espacio contra la orilla se sale de un impulso.
  climbStep: 0.45, leapSpeed: 9.5,
  airSeconds: 12, recoverRate: 4, drownDamage: 10, drownSeconds: 1,
  // Metros por segundo de una bala dentro del agua (fuera pega al instante).
  bulletSpeed: 25
});
export const movementConfig = Object.freeze({ walkSpeed: 4.5, sprintSpeed: 7, crouchSpeed: 2.5, acceleration: 28, deceleration: 32, gravity: -24, jumpSpeed: 8, standingHeight: 1.8, crouchingHeight: 1.1, radius: 0.35 });
export const fpsConfig = Object.freeze({
  stepSeconds: 1 / networkConfig.simulationHz, maxFrameSeconds: 0.1, clockToleranceSeconds: 1e-9, groundTolerance: 0.00001,
  eyeInset: 0.16, airControl: 0.35, aimSpeedMultiplier: 0.65,
  aimFovMultiplier: 0.8, cameraResponse: 16, mouseRadians: 0.002,
  minFov: 70, maxFov: 110, minSensitivity: 0.3, maxSensitivity: 3,
  minRenderScale: 0.5, maxRenderScale: 1, bobAmplitude: 0.025, bobFrequency: 9,
  diagnosticsIntervalMs: 250, shadowMapSize: 1024, menuRenderHz: 15,
  /** Tope de cuadros dibujados por segundo (la simulación y la red siguen a su ritmo). */
  maxRenderFps: 60
});
export interface ViewSettings { fov: number; sensitivity: number; renderScale: number; headBob: boolean; shadows: boolean }
export const defaultViewSettings: Readonly<ViewSettings> = Object.freeze({ fov: 90, sensitivity: 1, renderScale: 1, headBob: false, shadows: true });
/**
 * Calidad gráfica de Opciones: cada nivel solo ajusta la resolución de la vista y las sombras,
 * así que no es un ajuste aparte (si alguien mueve esos controles, ningún nivel queda marcado).
 */
export const graphicsPresets = Object.freeze([
  { id: 'alta', label: 'Alta', renderScale: 1, shadows: true },
  { id: 'media', label: 'Media', renderScale: 0.7, shadows: true },
  { id: 'baja', label: 'Baja', renderScale: 0.5, shadows: false }
] as const);
/** `shootThrough`: frena a las personas, pero balas y rayos la cruzan (cercas, barandales). */
export interface BoxCollider { readonly id: string; readonly min: Vec3; readonly max: Vec3; readonly shootThrough?: boolean }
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
  /** Solo cuerpo a cuerpo: el golpe pega `hitSeconds` después, en un arco al frente. La "munición" son las teclas. */
  readonly melee?: { readonly range: number; readonly arcDegrees: number; readonly hitSeconds: number; readonly keysPerHit: number; readonly emptyDamage: number };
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
    reloadSeconds: 1.33, reloadEmptySeconds: 1.53, equipSeconds: 0.5, range: 45, fireType: 'auto', shotVisualSeconds: 0.12, hitMarkerSeconds: 0.18 },
  // Teclado: sin reserva real (no se gasta al recargar); sin teclas pega a la mitad.
  'ow-teclado': { id: 'ow-teclado', name: 'TECLADO', magazineSize: 104, reserveAmmo: 999, damage: 45, shotsPerSecond: 1.667,
    reloadSeconds: 1.8, reloadEmptySeconds: 1.8, equipSeconds: 0.35, range: 1.6, fireType: 'auto', shotVisualSeconds: 0.12, hitMarkerSeconds: 0.2,
    melee: { range: 1.6, arcDegrees: 120, hitSeconds: 0.25, keysPerHit: 18, emptyDamage: 22 } },
  // Francotirador .50: un tiro lento y casi mortal (con chaleco no mata de uno), cargador corto y mucho alcance. Los tiempos salen de las animaciones del modelo.
  'ow-50': { id: 'ow-50', name: 'OW-50', magazineSize: 10, reserveAmmo: 30, damage: 85, shotsPerSecond: 0.9,
    reloadSeconds: 3.5, reloadEmptySeconds: 4.5, equipSeconds: 2.1, range: 300, fireType: 'semi', shotVisualSeconds: 0.2, hitMarkerSeconds: 0.25 },
  // Te Sientas: tajo flácido, un poco más lento que el teclado; la «munición» son las pilas (una por golpe).
  'ow-te-sientas': { id: 'ow-te-sientas', name: 'TE SIENTAS', magazineSize: 8, reserveAmmo: 999, damage: 40, shotsPerSecond: 1.667,
    reloadSeconds: 1.8, reloadEmptySeconds: 1.8, equipSeconds: 0.35, range: 1.7, fireType: 'auto', shotVisualSeconds: 0.12, hitMarkerSeconds: 0.2,
    melee: { range: 1.7, arcDegrees: 120, hitSeconds: 0.25, keysPerHit: 1, emptyDamage: 20 } },
  // Bazooka: un cohete por carga; vuela y explota (`rocketConfig`). `damage` es el de un impacto directo.
  'ow-bazooka': { id: 'ow-bazooka', name: 'BAZOOKA', magazineSize: 1, reserveAmmo: 5, damage: 150, shotsPerSecond: 0.6,
    reloadSeconds: 3.5, reloadEmptySeconds: 3.5, equipSeconds: 1.5, range: 220, fireType: 'semi', shotVisualSeconds: 0.2, hitMarkerSeconds: 0.25 }
} as const satisfies Record<string, WeaponStats>;
export type WeaponId = keyof typeof weaponStats;
export const weaponSlots = ['ow-2000', 'ow-m4', 'ow-engrapadora', 'ow-rayo', 'ow-impresora', 'ow-teclado', 'ow-te-sientas', 'ow-50', 'ow-bazooka'] as const satisfies readonly WeaponId[];
/** Categorías de arma: a distancia (disparan o se lanzan) y cuerpo a cuerpo (las que traen `melee`: teclado, bates, cuchillos…). */
export type WeaponCategory = 'ranged' | 'melee';
export const weaponCategory = (id: WeaponId): WeaponCategory => (weaponStats[id] as WeaponStats).melee ? 'melee' : 'ranged';
export const initialWeaponId: WeaponId = 'ow-2000';
/** Tesorería: precio en clips de cada arma que se compra (una sola vez). La pistola y la taza son de todos; el garrafón sale en el mapa. */
export const weaponPrices: Readonly<Partial<Record<WeaponId, number>>> = Object.freeze({ 'ow-teclado': 200, 'ow-te-sientas': 250, 'ow-m4': 300, 'ow-engrapadora': 400, 'ow-rayo': 600, 'ow-impresora': 800, 'ow-50': 1200, 'ow-bazooka': 1500 });
export const freeWeapons: readonly WeaponId[] = weaponSlots.filter((id) => weaponPrices[id] === undefined);
/** Cuántas armas de cada tipo entran a una partida en sala (más el arrojable). */
export const loadoutLimits: Readonly<Record<WeaponCategory, number>> = Object.freeze({ ranged: 2, melee: 1 });
/** Todas las armas de golpe: es el equipo de las salas con «Solo cuerpo a cuerpo» (sin comprar nada, para que nadie tenga ventaja). */
export const meleeWeapons: readonly WeaponId[] = weaponSlots.filter((id) => weaponCategory(id) === 'melee');
/** Deja un equipo válido: solo lo disponible, sin pasar del cupo y siempre con al menos un arma de rango. */
export function cleanLoadout(wanted: readonly WeaponId[], available: readonly WeaponId[]): WeaponId[] {
  const take = (category: WeaponCategory) => wanted.filter((id, i) => available.includes(id) && weaponCategory(id) === category && wanted.indexOf(id) === i).slice(0, loadoutLimits[category]);
  let ranged = take('ranged');
  if (!ranged.length) ranged = available.filter((id) => weaponCategory(id) === 'ranged').slice(0, 1);
  const chosen = [...ranged, ...take('melee')];
  return weaponSlots.filter((id) => chosen.includes(id));
}
/** Taza granada: se lanza con G, rebota, explota en café y se recarga con el tiempo. */
export const grenadeConfig = Object.freeze({
  cooldownSeconds: 20, releaseSeconds: 0.2, fuseSeconds: 2, throwSpeed: 13, throwLift: 0.14, inheritVelocity: 0.5,
  gravity: -12, radius: 0.08, restitution: 0.45, friction: 0.75,
  blastRadius: 5, maxDamage: 120, minDamage: 15, selfDamageFactor: 0.5, lingerSeconds: 2, maxActive: 16
});
/**
 * Cohete de la bazooka: avanza a `speed` m/s y explota al tocar algo o al acabarse el alcance. `vehicleDamage`: impacto directo
 * contra el helicóptero (2500 de blindaje: dos cohetes); si explota cerca le quita hasta `vehicleSplash`.
 */
export const rocketConfig = Object.freeze({ weapon: 'ow-bazooka', speed: 45, blastRadius: 5.5, maxDamage: 130, minDamage: 25, selfDamageFactor: 0.5,
  vehicleDamage: 1300, vehicleSplash: 700, lingerSeconds: 0.5, maxActive: 16 });
/** Chaleco antibalas: armadura extra que se come el daño antes que la vida. Aparece en el piso, flotando, y reaparece solo. */
export const vestConfig = Object.freeze({ armor: 50, pickupRadius: 1.3, respawnSeconds: 30, spinSecondsPerTurn: 3, hoverHeight: 0.9 });
/**
 * Recogibles del piso. `maxActive` = cuántos hay a la vez en el mapa (el resto de los puntos queda vacío y rota).
 * vest: da `amount` de armadura. medkit: cura `amount` de vida. mug: +1 taza (tope `cap`, y +1 sola cada `rechargeSeconds`).
 */
export type PickupKind = 'vest' | 'mug' | 'medkit' | 'jug' | 'sniper' | 'bazooka';
export const pickupConfig = Object.freeze({
  vest: { amount: vestConfig.armor, maxActive: 4, respawnSeconds: 30, pickupRadius: 1.3 },
  medkit: { amount: 50, maxActive: 3, respawnSeconds: 25, pickupRadius: 1.3 },
  mug: { amount: 1, maxActive: 3, respawnSeconds: 20, pickupRadius: 1.2, cap: 4, rechargeSeconds: 20 },
  // Garrafón: hasta 3 a la vez y vuelve rápido para poder probarlo (el valor "raro" era 1 y 45 s). Solo se carga uno.
  jug: { amount: 1, maxActive: 3, respawnSeconds: 15, pickupRadius: 1.3, cap: 1 },
  // Armas que salen en un punto al azar: quien las recoge las tiene hasta que muere.
  sniper: { amount: 1, weapon: 'ow-50' as const, maxActive: 1, respawnSeconds: 45, pickupRadius: 1.4 },
  bazooka: { amount: 1, weapon: 'ow-bazooka' as const, maxActive: 1, respawnSeconds: 60, pickupRadius: 1.4 },
  spinSecondsPerTurn: 3, hoverHeight: 0.9
});
/** Garrafón granada: no hace daño; moja la pantalla de quien esté cerca y sin pared en medio. */
export const jugConfig = Object.freeze({ blastRadius: 5, wetSeconds: 3 });
/** Tras estos segundos sin recibir daño, la vida (no el chaleco) sube sola, de a poco. */
export const regenConfig = Object.freeze({ delaySeconds: 8, healthPerSecond: 5 });
export const combatConfig = Object.freeze({ maxHealth: 100, maxArmor: vestConfig.armor, respawnSeconds: 3, spawnProtectionSeconds: 1, weapon: weaponStats['ow-2000'], weapons: weaponStats });

/** Clips (la moneda del juego; en el código, `coins`) al terminar una partida en sala (la práctica no da). Solo el servidor las calcula y las guarda. */
export const rewardConfig = Object.freeze({ elimination: 10, finish: 20, win: 50, find: 15, survive: 40 });
/** Lo que hizo cada jugador en una partida. `completed` = llegó al final (no se canceló por falta de jugadores). */
export interface MatchPlayer { readonly id: string; readonly eliminations: number; readonly finds: number; readonly survived: number; readonly winner: boolean }
export interface MatchSummary { readonly mode: 'ffa' | 'prop-hunt' | 'payroll'; readonly completed: boolean; readonly players: readonly MatchPlayer[] }
export interface RewardLine { readonly label: string; readonly coins: number }
export function rewardFor(player: MatchPlayer, completed: boolean): { total: number; lines: RewardLine[] } {
  const lines: RewardLine[] = [
    { label: `Eliminaciones × ${player.eliminations}`, coins: player.eliminations * rewardConfig.elimination },
    { label: `Objetos encontrados × ${player.finds}`, coins: player.finds * rewardConfig.find },
    { label: `Rondas sobrevividas × ${player.survived}`, coins: player.survived * rewardConfig.survive },
    { label: 'Terminar la partida', coins: completed ? rewardConfig.finish : 0 },
    { label: 'Ganar', coins: completed && player.winner ? rewardConfig.win : 0 }
  ].filter((line) => line.coins > 0);
  return { total: lines.reduce((sum, line) => sum + line.coins, 0), lines };
}
/** Mi-24 del Vecindario. `body`: puntos del fuselaje a lo largo (metros desde el mástil), de la cola al morro. */
export const heliConfig = Object.freeze({
  body: [-8.4, -6.3, -4.2, -2.1, 0, 2.1, 4.2, 5.5], halfWidth: 1.1, height: 3.6, boardReach: 3.6,
  spoolSeconds: 5, stopSeconds: 7, turnRate: 1.7, fallSpeed: 14,
  // Vuelo tipo Battlefield. El rotor empuja hacia «arriba» del aparato: al inclinarlo avanza o se desliza, y el aire lo frena.
  // `lift`: fuerza extra del colectivo (subir/bajar), hasta `climbSpeed`. `assist`: inclinación (rad) que se compensa sola sin perder altura.
  // `drag`: freno del aire (`side` mayor para que siga a su morro; `square` crece con la velocidad). `turnAccel`: inercia de la cola.
  flight: { gravity: 9.8, lift: 7, climbSpeed: 9, assist: 0.35, drag: { forward: 0.25, side: 0.36, square: 0.002 }, turnAccel: 2.8, turnGain: 2.5, groundEffect: 3 },
  limits: { x: 70, z: 52, ceiling: 70 }, returnSeconds: 45,
  // Inclinación que sigue al ratón (`gain` la exagera para que se note con la cámara girando): `down` morro abajo, `up` morro arriba (radianes). Menos de `still` cuenta como nivelado.
  tilt: { gain: 1.5, down: 0.75, up: 0.55, rate: 1.2, still: 0.06, bank: 0.4, bankRate: 1.1 },
  // Sin piloto, si toca el suelo cayendo a más de `speed` m/s explota; reaparece en el helipuerto a los `respawnSeconds`.
  crash: { speed: 6, respawnSeconds: 15, radius: 10, damage: 90 },
  // Blindaje: cada arma le quita su daño normal (M4: 125 tiros; OW-50: 30). La taza granada, hasta `grenade`.
  health: 2500, grenade: 400,
  // Llave: sin ella no enciende. Aparece a `minDistance` m o más del aparato y, tirada `returnSeconds`, cambia de lugar.
  key: { pickupRadius: 1.4, returnSeconds: 60, minDistance: 20 },
  seat: { forward: 4.6, up: 1 }, camera: { distance: 19, height: 5.5 },
  gun: { everyTicks: 3, damage: 14, range: 150, forward: 7.6, side: 1.12, up: 1, arc: 0.75 }
});
/** Caídas en el Vecindario (saltar del helicóptero o de una azotea): hasta `safeHeight` metros no pasa nada. */
export const fallConfig = Object.freeze({ safeHeight: 4, damagePerMeter: 8 });
