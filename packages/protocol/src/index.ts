import { parseCharacterLook, defaultCharacterLook } from '@office/game-config/characters';
import type { CharacterLook } from '@office/game-config/characters';
import { mapIds } from '@office/game-config/maps';
import { lobbyMaps, ffaChoices, huntMaps } from '@office/game-config/ffa';
import { payrollChoices, botConfig } from '@office/game-config/payroll';
import { huntSettingLimits as limits } from '@office/game-config/prop-hunt';
import { z } from 'zod';
import { chatConfig, kickConfig, networkConfig, roomSizeChoices, weaponSlots } from '@office/game-config';
import type { WeaponId } from '@office/game-config';
export const inputSchema = z.strictObject({
  version: z.literal(networkConfig.protocolVersion), type: z.literal('input'),
  sequence: z.number().int().min(0).max(2 ** 31 - 1),
  moveX: z.number().finite().min(-1).max(1), moveZ: z.number().finite().min(-1).max(1),
  yaw: z.number().finite().min(-Math.PI).max(Math.PI),
  pitch: z.number().finite().min(-Math.PI / 2).max(Math.PI / 2),
  jump: z.boolean(), sprint: z.boolean(), crouch: z.boolean(), fire: z.boolean(), aim: z.boolean(),
  reload: z.boolean(), slot: z.number().int().min(1).max(weaponSlots.length), grenade: z.boolean(), jug: z.boolean().default(false), draw: z.boolean().default(false), interact: z.boolean().default(false), liftFloor: z.number().int().min(0).max(7).nullable().default(null),
  transform: z.boolean().default(false), revert: z.boolean().default(false), freeze: z.boolean().default(false), clone: z.boolean().default(false),
  turn: z.number().int().min(-1).max(1).default(0)
});
export type PlayerInput = z.infer<typeof inputSchema>;
export const characterLookSchema = z.unknown().transform((value, ctx): CharacterLook => {
  const look = parseCharacterLook(value);
  if (look) return look;
  ctx.addIssue({ code: 'custom', message: 'Aspecto de personaje inválido.' });
  return z.NEVER;
});
export const guestSchema = z.strictObject({
  mode: z.enum(['ffa', 'prop-hunt', 'payroll']).optional(),
  version: z.literal(networkConfig.protocolVersion),
  appearance: characterLookSchema.default(() => structuredClone(defaultCharacterLook)),
  mapId: z.enum(mapIds).default('corporate-floor-practice'),
  name: z.string().trim().min(1).max(20).regex(/^[\p{L}\p{N} _-]+$/u),
  /** Nombre de la sala, solo al crearla. Si no viene, la sala se llama "Sala de <quien la creó>". */
  roomName: z.string().trim().min(1).max(24).regex(/^[\p{L}\p{N} _-]+$/u).optional(),
  /** Sala de «Solo»: una sola persona, no sale en la lista y se puede iniciar sin más gente. Solo se pide al crearla. */
  solo: z.boolean().optional()
});
export type Guest = z.infer<typeof guestSchema>;
/** Una sala de la lista para unirse. Lo arma el servidor; "joinable" ya resume si hay lugar y si se puede entrar. */
export const roomInfoSchema = z.strictObject({
  id: z.string().min(1).max(64), name: z.string().min(1).max(40), host: z.string().max(20),
  mode: z.enum(['ffa', 'prop-hunt', 'payroll']), mapId: z.enum(mapIds),
  phase: z.enum(['lobby', 'loading', 'countdown', 'playing', 'results']),
  players: z.number().int().nonnegative().max(networkConfig.maxPlayers), max: z.number().int().positive().max(networkConfig.maxPlayers),
  joinable: z.boolean()
});
export type RoomInfo = z.infer<typeof roomInfoSchema>;
export const roomListSchema = z.array(roomInfoSchema).max(50);
/** Avisos enviados por la frontera de validación. */
export interface ServerNotice { readonly type: 'notice'; readonly code: 'version-mismatch' | 'invalid-input' | 'rate-limited' | 'room-full' }
const vectorSchema = z.strictObject({ x: z.number().finite(), y: z.number().finite(), z: z.number().finite() });
export const movementStateSchema = z.strictObject({ position: vectorSchema, velocity: vectorSchema, grounded: z.boolean(), crouched: z.boolean(), jumpHeld: z.boolean(), stamina: z.number().min(0).max(1).optional(), tired: z.boolean().optional() });
const ammoSchema = z.strictObject({ ammo: z.number().int().nonnegative(), reserve: z.number().int().nonnegative() });
export const combatStateSchema = z.strictObject({
  health: z.number().int().min(0).max(160), alive: z.boolean(),
  // Último paso en que este jugador le hizo daño a alguien: enciende la mira en rojo.
  hitTick: z.number().int().nonnegative(),
  // Aire que queda al bucear, en pasos de simulación.
  air: z.number().int().min(0).max(3600),
  // Armadura del chaleco: recibe el daño antes que la vida.
  armor: z.number().int().min(0).max(50),
  // Tazas granada en el inventario (máximo 4).
  mugs: z.number().int().min(0).max(4),
  // Arrojable en la mano (G taza, H garrafón); se lanza con clic.
  held: z.enum(['mug', 'jug']).nullable(),
  // Garrafones en el inventario y, si te mojaron, cuándo y con cuánta fuerza.
  jugs: z.number().int().min(0).max(1), wet: z.strictObject({ tick: z.number().int().nonnegative(), strength: z.number().min(0).max(1) }).nullable(),
  ammo: z.number().int().nonnegative(), reserve: z.number().int().nonnegative(),
  weapon: z.enum(weaponSlots),
  // Munición guardada de cada arma; ammo y reserve son las de la arma en mano.
  stash: z.strictObject(Object.fromEntries(weaponSlots.map((id) => [id, ammoSchema])) as Record<WeaponId, typeof ammoSchema>),
  state: z.enum(['Idle', 'Equipping', 'Firing', 'Reloading', 'Aiming', 'Sprinting', 'Empty']),
  // Golpe cuerpo a cuerpo en curso: tick en que pega (0 = ninguno).
  swingTick: z.number().int().nonnegative(),
  readyTick: z.number().int().nonnegative(), respawnTick: z.number().int().nonnegative(),
  protectedUntilTick: z.number().int().nonnegative(), fireHeld: z.boolean(),
  // Tick en que vuelve a haber una taza granada lista.
  grenadeReadyTick: z.number().int().nonnegative(),
  shots: z.number().int().nonnegative(), reloads: z.number().int().nonnegative(),
  eliminations: z.number().int().nonnegative(), deaths: z.number().int().nonnegative(),
  lastDamage: z.strictObject({ tick: z.number().int().nonnegative(), origin: vectorSchema, amount: z.number().positive().max(160) }).nullable(),
  lastElimination: z.strictObject({ tick: z.number().int().nonnegative(), byId: z.string().min(1).max(64), byName: guestSchema.shape.name,
    cause: z.enum(['shot', 'grenade', 'drown', 'fall', 'payroll']), weapon: z.enum(weaponSlots).optional() }).nullable(),
  lastShot: z.strictObject({ tick: z.number().int().nonnegative(), origin: vectorSchema, point: vectorSchema,
    targetId: z.string().nullable(), damage: z.number().nonnegative(), wet: z.boolean().optional() }).nullable()
});
export type CombatState = z.infer<typeof combatStateSchema>;
export const disguiseSchema = z.strictObject({
  prop: z.string().min(1).max(32), yaw: z.number().finite(), frozen: z.boolean()
});
export type Disguise = z.infer<typeof disguiseSchema>;
/** Copia inmóvil del disfraz que deja un escondido para engañar. Un golpe o disparo la deshace. */
export const propCloneSchema = z.strictObject({
  id: z.number().int().nonnegative(), owner: z.string().max(64), prop: z.string().min(1).max(32), yaw: z.number().finite(),
  position: z.strictObject({ x: z.number().finite(), y: z.number().finite(), z: z.number().finite() })
});
export type PropClone = z.infer<typeof propCloneSchema>;
export const huntStateSchema = z.strictObject({
  clones: z.array(propCloneSchema).max(192),
  phase: z.enum(['waiting', 'hiding', 'hunting', 'ended']), seed: z.number().int().min(0).max(2 ** 32 - 1),
  round: z.number().int().nonnegative(), endsTick: z.number().int().nonnegative(),
  winner: z.enum(['hunters', 'hidden']).nullable(), lastFound: z.string().nullable()
});
export type HuntState = z.infer<typeof huntStateSchema>;
/** Sala de espera antes de jugar en grupo. */
export const huntSettingsSchema = z.strictObject({
  huntSeconds: z.number().int().min(limits.huntSeconds[0]).max(limits.huntSeconds[1]),
  hideSeconds: z.number().int().min(limits.hideSeconds[0]).max(limits.hideSeconds[1]),
  rounds: z.number().int().min(limits.rounds[0]).max(limits.rounds[1])
});
export const ffaSettingsSchema = z.strictObject({
  mapId: z.enum(lobbyMaps),
  durationSeconds: z.number().int().refine(v => (ffaChoices.durationSeconds as readonly number[]).includes(v) || payrollChoices.timeSeconds.includes(v)),
  eliminationLimit: z.number().int().refine(v => (ffaChoices.eliminationLimit as readonly number[]).includes(v)),
  meleeOnly: z.boolean(),
  /** Solo «Corre por tu nómina»: bots que el servidor pone a correr. */
  bots: z.number().int().min(0).max(botConfig.max)
});
export const lobbySchema = z.strictObject({
  phase: z.enum(['lobby', 'loading', 'countdown', 'playing', 'results']), host: z.string().max(64), ready: z.array(z.string().max(64)).max(networkConfig.maxPlayers),
  round: z.number().int().nonnegative(), settings: huntSettingsSchema,
  /** Sala de «Solo»: se inicia con una sola persona. */
  solo: z.boolean().optional(),
  /** Cuántas personas caben en la sala; lo elige quien la creó. */
  maxPlayers: z.number().int().min(2).max(networkConfig.maxPlayers),
  ffa: z.strictObject({
    settings: ffaSettingsSchema,
    revision: z.number().int().nonnegative(), loaded: z.array(z.string()).max(networkConfig.maxPlayers),
    deadlineTick: z.number().int().nonnegative(), endsTick: z.number().int().nonnegative(),
    result: z.strictObject({ reason: z.enum(['limit', 'time', 'players', 'loading']), winners: z.array(z.string()).max(networkConfig.maxPlayers),
      ranking: z.array(z.strictObject({ id: z.string(), name: z.string(), eliminations: z.number().int().nonnegative(), deaths: z.number().int().nonnegative(),
        /** Solo «Corre por tu nómina»: si ganó, su lugar y la ronda en la que cayó. */ crossed: z.boolean().optional(), order: z.number().int().nonnegative().optional(), round: z.number().int().positive().optional() })).max(128) }).nullable()
  }).optional()
});
export type LobbyState = z.infer<typeof lobbySchema>;
export const lobbyMessageSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('ffa-settings'), settings: ffaSettingsSchema.partial().refine(s => Object.keys(s).length > 0) }),
  z.strictObject({ type: z.literal('loaded'), mapId: z.enum(lobbyMaps), revision: z.number().int().nonnegative() }),
  z.strictObject({ type: z.literal('ready'), ready: z.boolean() }),
  z.strictObject({ type: z.literal('start') }),
  z.strictObject({ type: z.literal('settings'), settings: huntSettingsSchema }),
  z.strictObject({ type: z.literal('again') }),
  /** Quien creó la sala termina la partida y todos vuelven a la sala de espera. */
  z.strictObject({ type: z.literal('stop') }),
  z.strictObject({ type: z.literal('max-players'), maxPlayers: z.number().int().refine(v => (roomSizeChoices as readonly number[]).includes(v)) }),
  z.strictObject({ type: z.literal('mode'), mode: z.enum(['ffa', 'prop-hunt', 'payroll']) }),
  z.strictObject({ type: z.literal('hunt-map'), mapId: z.enum(huntMaps) }),
  z.strictObject({ type: z.literal('loadout'), weapons: z.array(z.enum(weaponSlots)).max(weaponSlots.length) })
]);
export type LobbyMessage = z.infer<typeof lobbyMessageSchema>;
/** Lo que manda el cliente al chat: solo el texto. Nombre y autor los pone el servidor. */
export const chatSendSchema = z.strictObject({ type: z.literal('chat'), text: z.string().min(1).max(chatConfig.maxLength) });
export const chatEntrySchema = z.strictObject({ type: z.literal('chat'), id: z.string().min(1).max(64), name: guestSchema.shape.name, text: z.string().min(1).max(chatConfig.maxLength) });
export type ChatEntry = z.infer<typeof chatEntrySchema>;
/** Expulsar por votación. El cliente solo propone (quien creó la sala) y vota; el servidor cuenta, decide y expulsa. */
export const kickMessageSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('start'), targetId: z.string().min(1).max(64) }),
  z.strictObject({ type: z.literal('vote'), yes: z.boolean() })
]);
export type KickMessage = z.infer<typeof kickMessageSchema>;
export const kickPollSchema = z.strictObject({
  type: z.literal('kick-poll'),
  poll: z.strictObject({ targetId: z.string().min(1).max(64), targetName: guestSchema.shape.name, byName: guestSchema.shape.name,
    yes: z.number().int().nonnegative(), no: z.number().int().nonnegative(), needed: z.number().int().positive(),
    voted: z.array(z.string().max(64)).max(networkConfig.maxPlayers), seconds: z.number().int().nonnegative().max(kickConfig.voteSeconds) }).nullable()
});
export type KickPoll = NonNullable<z.infer<typeof kickPollSchema>['poll']>;
export const kickResultSchema = z.strictObject({
  type: z.literal('kick-result'), outcome: z.enum(['kicked', 'rejected', 'expired', 'cancelled', 'denied']),
  targetName: z.string().max(40), text: z.string().max(120).optional()
});
export type KickResult = z.infer<typeof kickResultSchema>;
export const arenaPlayerSchema = z.strictObject({
  /** Armas que puede usar en esta sala; si falta, todas (invitados y práctica). */
  owned: z.array(z.enum(weaponSlots)).optional(),
  /** Equipo elegido en la sala de espera: lo único que se puede sacar durante la partida. */
  loadout: z.array(z.enum(weaponSlots)).optional(),
  /** Lo maneja el servidor: no es una persona. */
  bot: z.boolean().optional(),
  /** «Corre por tu nómina»: cuándo puede volver a empujar y cuándo lo empujaron por última vez (protege unos segundos). */
  /** Aturdido por un objeto que explotó: las entradas con secuencia entre `from` y `to` se vuelven pasos al azar (los calcula igual el cliente). */
  stun: z.strictObject({ from: z.number().int().nonnegative(), to: z.number().int().nonnegative(), seed: z.number().int().nonnegative() }).optional(),
  pushReadyTick: z.number().int().nonnegative().optional(), pushedTick: z.number().int().nonnegative().optional(),
  found: z.boolean().optional(), points: z.number().int().nonnegative().optional(),
  role: z.enum(['hunter', 'hidden']).optional(),
  disguise: disguiseSchema.nullable().optional(),
  changes: z.number().int().nonnegative().optional(), clonesUsed: z.number().int().nonnegative().optional(), noiseTick: z.number().int().nonnegative().optional(),
  appearance: characterLookSchema.optional(),
  id: z.string().min(1).max(64), name: guestSchema.shape.name,
  slot: z.number().int().min(0).max(networkConfig.maxParticipants - 1), connected: z.boolean(),
  yaw: z.number().finite(), pitch: z.number().finite(),
  lastProcessedSequence: z.number().int().min(-1), state: movementStateSchema, combat: combatStateSchema
});
export const heliStateSchema = z.strictObject({
  x: z.number().finite(), y: z.number().finite(), z: z.number().finite(), yaw: z.number().finite(),
  vx: z.number().finite(), vy: z.number().finite(), vz: z.number().finite(), rotor: z.number().min(0).max(1), landed: z.boolean(),
  // Inclinación del aparato: `pitch` positivo = morro abajo; `roll` es el giro sobre su eje largo.
  pitch: z.number().finite(), roll: z.number().finite(),
  // Velocidad de giro de la cola (rad/s): da inercia al girar.
  turn: z.number().finite(),
  // `wreck`: momento en que explotó (0 = entero). `last`: quién lo pilotó por última vez.
  wreck: z.number().int().nonnegative().optional(), health: z.number().int().nonnegative().optional(), by: z.string().max(64).nullable().optional(), last: z.string().max(64).nullable().optional(),
  pilot: z.string().max(64).nullable(), idleTick: z.number().int().nonnegative(),
  shot: z.strictObject({ tick: z.number().int().nonnegative(), left: z.boolean(), from: z.strictObject({ x: z.number().finite(), y: z.number().finite(), z: z.number().finite() }), to: z.strictObject({ x: z.number().finite(), y: z.number().finite(), z: z.number().finite() }) }).nullable()
});
export type HeliState = z.infer<typeof heliStateSchema>;
export const mapStateSchema = z.strictObject({
  heli: heliStateSchema.optional(),
  // Llave del helicóptero: dónde está tirada o quién la trae (`holder`).
  key: z.strictObject({ x: z.number().finite(), y: z.number().finite(), z: z.number().finite(), holder: z.string().max(64).nullable(), since: z.number().int() }).optional(),
  // side: -1 = la puerta se abrió hacia el lado contrario al de su animación original (quien la empujó estaba del otro lado).
  doors: z.array(z.strictObject({ open: z.boolean(), changedTick: z.number().int().nonnegative(), side: z.union([z.literal(1), z.literal(-1)]).optional() })).max(128),
  // Cristales ya rotos (su posición en `mapPanes`).
  broken: z.array(z.number().int().min(0).max(511)).max(512),
  lift: z.strictObject({ floor: z.number().int().min(0).max(7), y: z.number().finite(),
    target: z.number().int().min(0).max(7).nullable(), fromY: z.number().finite(), startedTick: z.number().int().nonnegative(),
    arriveTick: z.number().int().nonnegative(), queue: z.array(z.number().int().min(0).max(7)).max(8), riders: z.array(z.string()).max(networkConfig.maxPlayers) })
});
export type MapState = z.infer<typeof mapStateSchema>;
export const grenadeSchema = z.strictObject({
  id: z.number().int().nonnegative(), owner: z.string().max(64),
  position: vectorSchema, velocity: vectorSchema, bounces: z.number().int().nonnegative(),
  exploded: z.boolean(), kind: z.enum(['mug', 'jug']).default('mug')
});
export type GrenadeState = z.infer<typeof grenadeSchema>;
/** Cohete de bazooka en vuelo (o recién explotado, para que todos lo vean). */
export const rocketSchema = z.strictObject({
  id: z.number().int().nonnegative(), owner: z.string().max(64), position: vectorSchema, velocity: vectorSchema, exploded: z.boolean()
});
export type RocketState = z.infer<typeof rocketSchema>;
/** Estado de «Corre por tu nómina»: en qué parte de la canción va Omino-Pal y quién ya cruzó. */
export const payrollStateSchema = z.strictObject({
  /** singing = canta de espaldas (se puede correr); watching = voltea y mira; returning = vuelve a darles la espalda. */
  phase: z.enum(['singing', 'watching', 'returning', 'intermission']),
  /** Ronda en curso (empieza en 1) y cuántas personas corren en ella. Las que cayeron antes miran con cámara libre. */
  round: z.number().int().positive(), alive: z.number().int().nonnegative().max(networkConfig.maxParticipants),
  phaseTick: z.number().int().nonnegative(), phaseEndsTick: z.number().int().nonnegative(),
  cycle: z.number().int().nonnegative(), songTicks: z.number().int().nonnegative(),
  /** El tiempo se acabó y Omino-Pal dispara a quien falta. */ closing: z.boolean(),
  crossed: z.array(z.string().max(64)).max(networkConfig.maxParticipants),
  /** Disparos recientes de los francotiradores (qué cañón y a quién), para dibujarlos. */
  shots: z.array(z.strictObject({ id: z.string().max(64), tick: z.number().int().nonnegative(), cannon: z.number().int().nonnegative().max(63) })).max(64),
  /** Empujones recientes (quién empujó a quién), para avisar y dibujar. */
  /** Tick en que empezó la ronda: de aquí sale el momento de cada obstáculo móvil. */
  startTick: z.number().int().nonnegative(),
  /** Golpes recientes de obstáculos móviles (cuál de `nominaObstaculos`) y a quién aturdieron. */
  hits: z.array(z.strictObject({ obstacle: z.number().int().nonnegative().max(255), id: z.string().max(64), tick: z.number().int().nonnegative() })).max(32),
  /** Objetos que explotaron (posición en `nominaData.obstaculos`) y a quién aturdieron. */
  blasts: z.array(z.strictObject({ prop: z.number().int().nonnegative().max(2047), id: z.string().max(64), tick: z.number().int().nonnegative() })).max(64),
  pushes: z.array(z.strictObject({ by: z.string().max(64), to: z.string().max(64), tick: z.number().int().nonnegative() })).max(32)
});
export type PayrollState = z.infer<typeof payrollStateSchema>;
export const arenaSnapshotSchema = z.strictObject({
  version: z.literal(networkConfig.protocolVersion), tick: z.number().int().nonnegative(),
  players: z.array(arenaPlayerSchema).max(networkConfig.maxParticipants),
  payroll: payrollStateSchema.optional(),
  mapId: z.enum(mapIds), mapState: mapStateSchema, grenades: z.array(grenadeSchema).max(128).optional(), rockets: z.array(rocketSchema).max(32).optional(), vests: z.array(z.boolean()).max(32).optional(), mugs: z.array(z.boolean()).max(32).optional(), medkits: z.array(z.boolean()).max(32).optional(), jugs: z.array(z.boolean()).max(32).optional(), snipers: z.array(z.boolean()).max(64).optional(), bazookas: z.array(z.boolean()).max(64).optional(), hunt: huntStateSchema.optional(), lobby: lobbySchema.optional(),
  metrics: z.strictObject({ simulationMs: z.number().finite().nonnegative(), tickRate: z.number().finite().nonnegative(), rejectedInputs: z.number().int().nonnegative() })
});
export type ArenaPlayer = z.infer<typeof arenaPlayerSchema>;
export type ArenaSnapshot = z.infer<typeof arenaSnapshotSchema>;
export const pingSchema = z.strictObject({ nonce: z.number().int().nonnegative().max(2 ** 31 - 1) });
export const neutralInput = (sequence: number, yaw = 0, pitch = 0): PlayerInput => ({
  version: networkConfig.protocolVersion, type: 'input', sequence, yaw, pitch,
  moveX: 0, moveZ: 0, jump: false, sprint: false, crouch: false, aim: false,
  fire: false, reload: false, grenade: false, jug: false, draw: false, slot: 1, interact: false, liftFloor: null,
  transform: false, revert: false, freeze: false, clone: false, turn: 0
});
