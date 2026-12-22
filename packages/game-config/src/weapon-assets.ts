import type { Vec3 } from '@office/shared';
import type { WeaponId } from './index';
export interface WeaponAssetDefinition {
  readonly id: string; readonly name: string; readonly category: 'sidearm' | 'rifle' | 'smg' | 'shotgun' | 'precision' | 'grenade' | 'melee';
  /** Cuánto se cierra el campo de visión al apuntar (la mira telescópica); sin valor se usa el de `fpsConfig`. */
  readonly aimFovMultiplier?: number;
  readonly model: string;
  /** `fire` puede ser una lista de variaciones: se elige una al azar en cada disparo, sin repetir la misma dos veces seguidas. */
  readonly audio: { readonly fire: string | readonly string[]; readonly reload: string; readonly reloadGain: number; readonly gain: number; readonly referenceDistance: number; readonly maxDistance: number; readonly maxVoices: number;
    /** Sonidos sueltos de un arma, por nombre (por ejemplo `atorada` de la impresora). */
    readonly extra?: Readonly<Record<string, string>>;
    /** Velocidad de reproducción de la recarga (sin cambiar el tono) para que el sonido quepa en la animación. */
    readonly reloadRate?: number; readonly reloadEmptyRate?: number;
    /** Segundos después del último disparo en que suena `extra.atorada`. */
    readonly jamDelaySeconds?: number;
    /** Segundos que se espera para empezar el sonido de la recarga vacía (la animación empieza sacando la hoja atorada). */
    readonly reloadEmptyDelaySeconds?: number };
  /** Las armas cuerpo a cuerpo no tienen boca ni puerto de expulsión. */
  readonly sockets: { readonly muzzle?: string; readonly eject?: string };
  /** `equip` se reproduce al sacar el arma, si el modelo lo trae. */
  readonly animations: { readonly fire: string; readonly fireLast: string; readonly reload: string; readonly reloadEmpty: string; readonly equip?: string };
  readonly firstPerson: { readonly position: Vec3; readonly aimingPosition: Vec3; readonly rotation: Vec3; readonly scale: number; readonly fovDegrees: number;
    /** Cuánto sube e inclina el arma al recargar para que el cargador quede a la vista. */
    readonly reloadOffset: { readonly position: Vec3; readonly rotation: Vec3 } };
}
export const weaponAssets = {
  'ow-2000': {
    id: 'ow-2000', name: 'OW-2000', category: 'sidearm',
    model: 'assets/optimized/weapons/ow-2000/ow-2000.glb',
    audio: { fire: 'assets/optimized/weapons/ow-2000/fire.wav', reload: 'assets/optimized/weapons/ow-2000/reload.wav', reloadGain: 0.7, gain: 0.6, referenceDistance: 2, maxDistance: 40, maxVoices: 12 },
    sockets: { muzzle: 'Muzzle', eject: 'EjectPort' },
    animations: { fire: 'Fire', fireLast: 'FireLast', reload: 'Reload', reloadEmpty: 'ReloadEmpty' },
    firstPerson: { position: { x: 0.115, y: -0.065, z: 0.32 }, aimingPosition: { x: 0, y: -0.07, z: 0.32 }, rotation: { x: 0, y: Math.PI, z: 0 }, scale: 1, fovDegrees: 60,
      reloadOffset: { position: { x: -0.03, y: 0.045, z: 0.09 }, rotation: { x: -0.25, y: -0.35, z: 0.45 } } }
  },
  'ow-m4': {
    id: 'ow-m4', name: 'OW-M4', category: 'rifle',
    model: 'assets/optimized/weapons/ow-m4/ow-m4.glb',
    audio: { fire: 'assets/optimized/weapons/ow-m4/fire.wav', reload: 'assets/optimized/weapons/ow-m4/reload.wav', reloadGain: 0.7, gain: 0.55, referenceDistance: 2, maxDistance: 50, maxVoices: 16 },
    sockets: { muzzle: 'Muzzle', eject: 'EjectPort' },
    animations: { fire: 'Fire', fireLast: 'FireLast', reload: 'Reload', reloadEmpty: 'ReloadEmpty', equip: 'Charge' },
    firstPerson: { position: { x: 0.12, y: -0.17, z: 0.4 }, aimingPosition: { x: 0, y: -0.15, z: 0.4 }, rotation: { x: 0, y: Math.PI, z: 0 }, scale: 1, fovDegrees: 60,
      reloadOffset: { position: { x: -0.03, y: 0.05, z: 0.06 }, rotation: { x: -0.25, y: -0.3, z: 0.4 } } }
  },
  'ow-engrapadora': {
    id: 'ow-engrapadora', name: 'OW-ENGRAPADORA', category: 'sidearm',
    model: 'assets/optimized/weapons/ow-engrapadora/ow-engrapadora.glb',
    // reload.wav dura 1.28 s y la animación 1.17 s: se acelera 1.1x sin cambiar el tono.
    audio: { fire: 'assets/optimized/weapons/ow-engrapadora/fire.wav', reload: 'assets/optimized/weapons/ow-engrapadora/reload.wav', reloadGain: 0.7, gain: 0.6, referenceDistance: 2, maxDistance: 40, maxVoices: 12, reloadRate: 1.1, reloadEmptyRate: 1.1 },
    sockets: { muzzle: 'Muzzle', eject: 'EjectPort' },
    animations: { fire: 'Fire', fireLast: 'FireLast', reload: 'Reload', reloadEmpty: 'ReloadEmpty', equip: 'Equip' },
    firstPerson: { position: { x: 0.12, y: -0.13, z: 0.4 }, aimingPosition: { x: 0, y: -0.13, z: 0.4 }, rotation: { x: 0, y: Math.PI, z: 0 }, scale: 0.55, fovDegrees: 60,
      reloadOffset: { position: { x: -0.03, y: 0.045, z: 0.09 }, rotation: { x: -0.25, y: -0.35, z: 0.45 } } }
  },
  'ow-rayo': {
    id: 'ow-rayo', name: 'OW-RAYO', category: 'sidearm',
    model: 'assets/optimized/weapons/ow-rayo/ow-rayo.glb',
    // Tres variaciones del disparo (al azar). reload.wav dura 1.48 s: va tal cual en Reload (1.33 s) y a 1.25x en ReloadEmpty (1.17 s).
    audio: { fire: ['assets/optimized/weapons/ow-rayo/fire.wav', 'assets/optimized/weapons/ow-rayo/fire_2.wav', 'assets/optimized/weapons/ow-rayo/fire_3.wav'],
      reload: 'assets/optimized/weapons/ow-rayo/reload.wav', reloadGain: 0.7, gain: 0.6, referenceDistance: 2, maxDistance: 45, maxVoices: 12, reloadRate: 1, reloadEmptyRate: 1.25 },
    sockets: { muzzle: 'Muzzle', eject: 'EjectPort' },
    animations: { fire: 'Fire', fireLast: 'FireLast', reload: 'Reload', reloadEmpty: 'ReloadEmpty', equip: 'Equip' },
    firstPerson: { position: { x: 0.13, y: -0.13, z: 0.45 }, aimingPosition: { x: 0, y: -0.13, z: 0.45 }, rotation: { x: 0, y: Math.PI, z: 0 }, scale: 0.7, fovDegrees: 60,
      reloadOffset: { position: { x: -0.03, y: 0.05, z: 0.08 }, rotation: { x: -0.25, y: -0.3, z: 0.4 } } }
  },
  'ow-impresora': {
    id: 'ow-impresora', name: 'OW-IMPRESORA', category: 'smg',
    model: 'assets/optimized/weapons/ow-impresora/ow-impresora.glb',
    // reload.wav dura 2.0 s y la animación 1.33 s (1.53 s vacía): 1.5x y 1.3x. Tras el último disparo la hoja se atora y suena atorada.wav.
    audio: { fire: 'assets/optimized/weapons/ow-impresora/fire.wav', reload: 'assets/optimized/weapons/ow-impresora/reload.wav', reloadGain: 0.7, gain: 0.55, referenceDistance: 2, maxDistance: 40, maxVoices: 16,
      extra: { atorada: 'assets/optimized/weapons/ow-impresora/atorada.wav' }, jamDelaySeconds: 0.65, reloadRate: 1.5, reloadEmptyRate: 1.3, reloadEmptyDelaySeconds: 0.2 },
    sockets: { muzzle: 'Muzzle', eject: 'EjectPort' },
    animations: { fire: 'Fire', fireLast: 'FireLast', reload: 'Reload', reloadEmpty: 'ReloadEmpty', equip: 'Equip' },
    firstPerson: { position: { x: 0.16, y: -0.2, z: 0.55 }, aimingPosition: { x: 0, y: -0.2, z: 0.55 }, rotation: { x: 0, y: Math.PI, z: 0 }, scale: 0.45, fovDegrees: 60,
      reloadOffset: { position: { x: -0.03, y: 0.06, z: 0.06 }, rotation: { x: -0.2, y: -0.3, z: 0.35 } } }
  },
  'ow-50': {
    id: 'ow-50', name: 'OW-50', category: 'precision', aimFovMultiplier: 0.25,
    model: 'assets/optimized/weapons/ow-50/ow-50.glb',
    // fire.wav (3 s) lleva el disparo y el cerrojo. reload.wav (4.2 s): cargador fuera, dentro y palanca; a 1.2x cabe en Reload (3.5 s) y a 0.93x en ReloadEmpty (4.5 s).
    audio: { fire: 'assets/optimized/weapons/ow-50/fire.wav', reload: 'assets/optimized/weapons/ow-50/reload.wav', reloadGain: 0.8, gain: 1, referenceDistance: 4, maxDistance: 220, maxVoices: 6, reloadRate: 1.2, reloadEmptyRate: 0.93 },
    sockets: { muzzle: 'Muzzle', eject: 'EjectPort' },
    animations: { fire: 'Fire', fireLast: 'FireLast', reload: 'Reload', reloadEmpty: 'ReloadEmpty', equip: 'Equip' },
    firstPerson: { position: { x: 0.17, y: -0.2, z: 0.6 }, aimingPosition: { x: 0, y: -0.2, z: 0.6 }, rotation: { x: 0, y: Math.PI, z: 0 }, scale: 0.7, fovDegrees: 60,
      reloadOffset: { position: { x: -0.03, y: 0.06, z: 0.06 }, rotation: { x: -0.2, y: -0.3, z: 0.35 } } }
  },
  'ow-bazooka': {
    id: 'ow-bazooka', name: 'BAZOOKA', category: 'precision',
    model: 'assets/optimized/weapons/ow-bazooka/ow-bazooka.glb',
    audio: { fire: 'assets/optimized/weapons/ow-bazooka/fire.wav', reload: 'assets/optimized/weapons/ow-bazooka/reload.wav', reloadGain: 0.9, gain: 1, referenceDistance: 6, maxDistance: 220, maxVoices: 4 },
    sockets: { muzzle: 'Muzzle' },
    animations: { fire: 'Fire', fireLast: 'Fire', reload: 'Reload', reloadEmpty: 'Reload', equip: 'Equip' },
    firstPerson: { position: { x: 0.2, y: -0.22, z: 0.6 }, aimingPosition: { x: 0.11, y: -0.2, z: 0.6 }, rotation: { x: 0, y: Math.PI, z: 0 }, scale: 0.6, fovDegrees: 60,
      reloadOffset: { position: { x: -0.03, y: 0.02, z: 0.06 }, rotation: { x: 0, y: 0, z: 0 } } }
  },
  'ow-teclado': {
    id: 'ow-teclado', name: 'TECLADO', category: 'melee',
    model: 'assets/optimized/weapons/ow-teclado/ow-teclado.glb',
    audio: { fire: ['assets/optimized/weapons/ow-teclado/fire.wav', 'assets/optimized/weapons/ow-teclado/fire_2.wav', 'assets/optimized/weapons/ow-teclado/fire_3.wav'],
      reload: 'assets/optimized/weapons/ow-teclado/reload.wav', reloadGain: 0.7, gain: 0.6, referenceDistance: 1.5, maxDistance: 18, maxVoices: 8 },
    sockets: {},
    // En el teclado, "fire" y "fireLast" son los dos golpes que se alternan.
    animations: { fire: 'Golpe_A', fireLast: 'Golpe_B', reload: 'Recargar', reloadEmpty: 'Recargar' },
    // Las armas de golpe van más grandes y centradas que las de disparo: ocupan buena parte de la pantalla.
    firstPerson: { position: { x: 0.2, y: -0.2, z: 0.66 }, aimingPosition: { x: 0.2, y: -0.2, z: 0.66 }, rotation: { x: 0.3, y: Math.PI + 0.45, z: -0.3 }, scale: 0.64, fovDegrees: 60,
      reloadOffset: { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 } } }
  },
  'ow-te-sientas': {
    id: 'ow-te-sientas', name: 'TE SIENTAS', category: 'melee',
    model: 'assets/optimized/weapons/ow-te-sientas/ow-te-sientas.glb',
    audio: { fire: ['assets/optimized/weapons/ow-te-sientas/fire.wav', 'assets/optimized/weapons/ow-te-sientas/fire_2.wav'],
      reload: 'assets/optimized/weapons/ow-te-sientas/reload.wav', reloadGain: 0.7, gain: 0.6, referenceDistance: 1.5, maxDistance: 18, maxVoices: 8 },
    sockets: {},
    // Igual que el teclado: «fire» y «fireLast» son los dos tajos que se alternan.
    animations: { fire: 'Golpe_A', fireLast: 'Golpe_B', reload: 'Recargar', reloadEmpty: 'Recargar' },
    firstPerson: { position: { x: 0.2, y: -0.2, z: 0.66 }, aimingPosition: { x: 0.2, y: -0.2, z: 0.66 }, rotation: { x: 0.3, y: Math.PI + 0.45, z: -0.3 }, scale: 0.64, fovDegrees: 60,
      reloadOffset: { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 } } }
  }
} as const satisfies Record<WeaponId, WeaponAssetDefinition>;
export type WeaponAssetId = keyof typeof weaponAssets;
export const initialWeaponAssetId: WeaponAssetId = 'ow-2000';

/** Modelos de proyectil que se ven volar. Cada uno es un GLB pequeño de `assets/optimized/effects`. */
export type ProjectileModelId = 'bullet' | 'grapa' | 'rayo-laser' | 'hoja' | 'bala50';
export interface ProjectileProfile {
  readonly model: ProjectileModelId;
  /** El proyectil real es diminuto: se agranda para poder verlo en vuelo. */
  readonly scale: number;
  /** Metros por segundo del vuelo visual (el impacto lo decide el servidor al instante). */
  readonly speed: number;
  /** Vueltas por segundo sobre el eje de vuelo (0 = sin giro). */
  readonly spin: number;
  readonly trail: { readonly color: string; readonly width: number; readonly maxLength: number; readonly alpha: number } | null;
}
/** Marca que deja el disparo al pegar en una pared o en el piso. Si pega en un jugador no queda marca, solo el destello. */
export interface ImpactProfile {
  readonly kind: 'hole' | 'staple' | 'scorch' | 'sheet';
  /** Tamaño base de la marca, en metros. */
  readonly size: number;
  /** Segundos hasta que la marca desaparece sola; null = se queda hasta limpiar la ronda. */
  readonly lifetimeSeconds: number | null;
  readonly flashColor: string;
}
/** Proyectil y marca de cada arma: solo presentación, no cambia el daño ni lo que decide el servidor. */
export const weaponEffects = {
  'ow-2000': { projectile: { model: 'bullet', scale: 8, speed: 360, spin: 0, trail: { color: '#ffd173', width: 0.03, maxLength: 3, alpha: 0.55 } },
    impact: { kind: 'hole', size: 0.12, lifetimeSeconds: null, flashColor: '#d8f39b' } },
  'ow-m4': { projectile: { model: 'bullet', scale: 8, speed: 900, spin: 0, trail: { color: '#ffd173', width: 0.03, maxLength: 3, alpha: 0.55 } },
    impact: { kind: 'hole', size: 0.096, lifetimeSeconds: null, flashColor: '#ffd84a' } },
  'ow-engrapadora': { projectile: { model: 'grapa', scale: 3, speed: 160, spin: 0, trail: { color: '#cfd6de', width: 0.012, maxLength: 1.5, alpha: 0.5 } },
    impact: { kind: 'staple', size: 0.075, lifetimeSeconds: null, flashColor: '#e4eaf2' } },
  // El haz ya es largo y brillante: no lleva estela.
  'ow-rayo': { projectile: { model: 'rayo-laser', scale: 1.5, speed: 3000, spin: 0, trail: null },
    impact: { kind: 'scorch', size: 0.14, lifetimeSeconds: null, flashColor: '#ff5a3a' } },
  // La hoja va más lenta a propósito para que se vea; se queda pegada 30 s y se desvanece.
  'ow-impresora': { projectile: { model: 'hoja', scale: 1, speed: 100, spin: 5, trail: { color: '#ffffff', width: 0.02, maxLength: 1, alpha: 0.25 } },
    impact: { kind: 'sheet', size: 0.11, lifetimeSeconds: 30, flashColor: '#ffffff' } },
  // Bala .50 grande y rapidísima, con estela larga; deja un agujero grande.
  'ow-50': { projectile: { model: 'bala50', scale: 8, speed: 1500, spin: 0, trail: { color: '#ffe2a0', width: 0.05, maxLength: 6, alpha: 0.6 } },
    impact: { kind: 'hole', size: 0.2, lifetimeSeconds: null, flashColor: '#ffd84a' } },
  // La bazooka no traza balas: su cohete vuela aparte (`rocket-effects`).
  'ow-bazooka': { projectile: { model: 'bullet', scale: 1, speed: 1, spin: 0, trail: null }, impact: { kind: 'scorch', size: 0, lifetimeSeconds: null, flashColor: '#ffb347' } },
  // El teclado no dispara nada: estos valores no se usan.
  'ow-teclado': { projectile: { model: 'bullet', scale: 1, speed: 1, spin: 0, trail: null }, impact: { kind: 'hole', size: 0, lifetimeSeconds: null, flashColor: '#ffffff' } },
  'ow-te-sientas': { projectile: { model: 'bullet', scale: 1, speed: 1, spin: 0, trail: null }, impact: { kind: 'hole', size: 0, lifetimeSeconds: null, flashColor: '#ffffff' } }
} as const satisfies Record<WeaponId, { readonly projectile: ProjectileProfile; readonly impact: ImpactProfile }>;
