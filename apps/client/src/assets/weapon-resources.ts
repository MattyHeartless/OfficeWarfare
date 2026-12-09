import type { WeaponAssetId } from '@office/game-config/weapon-assets';
import ow2000Url from '../../../../assets/optimized/weapons/ow-2000/ow-2000.glb?url';
import owM4Url from '../../../../assets/optimized/weapons/ow-m4/ow-m4.glb?url';
/** Vite sirve el recurso local y publica una URL con hash en el build. */
export const weaponResourceUrls = { 'ow-2000': ow2000Url, 'ow-m4': owM4Url } satisfies Record<WeaponAssetId, string>;

import fireUrl from '../../../../assets/optimized/weapons/ow-2000/fire.wav?url';
import m4FireUrl from '../../../../assets/optimized/weapons/ow-m4/fire.wav?url';
export const weaponAudioUrls = { 'ow-2000': fireUrl, 'ow-m4': m4FireUrl } satisfies Record<WeaponAssetId, string>;

import bulletUrl from '../../../../assets/optimized/effects/bullet.glb?url';
export const bulletModelUrl = bulletUrl;

import reloadUrl from '../../../../assets/optimized/weapons/ow-2000/reload.wav?url';
import m4ReloadUrl from '../../../../assets/optimized/weapons/ow-m4/reload.wav?url';
export const weaponReloadUrls = { 'ow-2000': reloadUrl, 'ow-m4': m4ReloadUrl } satisfies Record<WeaponAssetId, string>;

import mugUrl from '../../../../assets/optimized/weapons/taza/taza.glb?url';
import mugThrowUrl from '../../../../assets/optimized/weapons/taza/throw.wav?url';
import mugBounceUrl from '../../../../assets/optimized/weapons/taza/bounce.wav?url';
import mugExplodeUrl from '../../../../assets/optimized/weapons/taza/explode.wav?url';
export const mugModelUrl = mugUrl;
/** Sonidos del edificio (puertas y ascensor), por nombre de archivo sin extensión. */
const mapSounds = import.meta.glob('../../../../assets/optimized/environments/office-tower/sonidos/*.wav', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
export const mapSoundUrls: Record<string, string> = Object.fromEntries(Object.entries(mapSounds).map(([path, url]) => [path.split('/').pop()!.replace('.wav', ''), url]));
export const mugSoundUrls = { throw: mugThrowUrl, bounce: mugBounceUrl, explode: mugExplodeUrl } as const;
