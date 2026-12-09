import type { Vec3 } from '@office/shared';
export interface WeaponAssetDefinition {
  readonly id: string; readonly name: string; readonly category: 'sidearm' | 'rifle' | 'smg' | 'shotgun' | 'precision' | 'grenade';
  readonly model: string;
  readonly audio: { readonly fire: string; readonly gain: number; readonly referenceDistance: number; readonly maxDistance: number; readonly maxVoices: number };
  readonly sockets: { readonly muzzle: string; readonly eject: string };
  readonly animations: { readonly fire: string; readonly fireLast: string; readonly reload: string; readonly reloadEmpty: string };
  readonly firstPerson: { readonly position: Vec3; readonly aimingPosition: Vec3; readonly rotation: Vec3; readonly scale: number; readonly fovDegrees: number;
    /** Cuánto sube e inclina el arma al recargar para que el cargador quede a la vista. */
    readonly reloadOffset: { readonly position: Vec3; readonly rotation: Vec3 } };
}
export const weaponAssets = {
  'ow-2000': {
    id: 'ow-2000', name: 'OW-2000', category: 'sidearm',
    model: 'assets/optimized/weapons/ow-2000/ow-2000.glb',
    audio: { fire: 'assets/optimized/weapons/ow-2000/fire.wav', gain: 0.6, referenceDistance: 2, maxDistance: 40, maxVoices: 12 },
    sockets: { muzzle: 'Muzzle', eject: 'EjectPort' },
    animations: { fire: 'Fire', fireLast: 'FireLast', reload: 'Reload', reloadEmpty: 'ReloadEmpty' },
    firstPerson: { position: { x: 0.115, y: -0.065, z: 0.32 }, aimingPosition: { x: 0, y: -0.07, z: 0.32 }, rotation: { x: 0, y: Math.PI, z: 0 }, scale: 1, fovDegrees: 60,
      reloadOffset: { position: { x: -0.03, y: 0.045, z: 0.09 }, rotation: { x: -0.25, y: -0.35, z: 0.45 } } }
  }
} as const satisfies Record<string, WeaponAssetDefinition>;
export type WeaponAssetId = keyof typeof weaponAssets;
export const initialWeaponAssetId: WeaponAssetId = 'ow-2000';
