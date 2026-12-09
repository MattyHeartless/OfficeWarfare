import type { WeaponAssetId } from '@office/game-config/weapon-assets';
import ow2000Url from '../../../../assets/optimized/weapons/ow-2000/ow-2000.glb?url';
/** Vite sirve el recurso local y publica una URL con hash en el build. */
export const weaponResourceUrls = { 'ow-2000': ow2000Url } satisfies Record<WeaponAssetId, string>;

import fireUrl from '../../../../assets/optimized/weapons/ow-2000/fire.wav?url';
export const weaponAudioUrls = { 'ow-2000': fireUrl } satisfies Record<WeaponAssetId, string>;
