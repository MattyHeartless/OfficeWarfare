import type { WeaponId } from '@office/game-config';

export const weaponNames: Record<WeaponId, string> = { 'ow-2000': 'Pistola 2000', 'ow-m4': 'M4', 'ow-engrapadora': 'Engrapadora', 'ow-rayo': 'Rayo', 'ow-impresora': 'Impresora', 'ow-teclado': 'Teclado', 'ow-te-sientas': 'Te Sientas' };
/** Retrato de cada modelo (`assets/optimized/weapons/<id>/preview.webp`). */
const previews = import.meta.glob<string>('../../../../assets/optimized/weapons/*/preview.webp', { eager: true, query: '?url', import: 'default' });
export const mugPreview = previews['../../../../assets/optimized/weapons/taza/preview.webp'];
export const weaponPreview = (id: WeaponId) => previews[`../../../../assets/optimized/weapons/${id}/preview.webp`];
