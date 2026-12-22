import type { WeaponId } from '@office/game-config';

export const weaponNames: Record<WeaponId, string> = { 'ow-bazooka': 'Bazooka', 'ow-2000': 'Pistola 2000', 'ow-m4': 'M4', 'ow-engrapadora': 'Engrapadora', 'ow-rayo': 'Rayo', 'ow-impresora': 'Impresora', 'ow-teclado': 'Teclado', 'ow-te-sientas': 'Te Sientas', 'ow-50': 'Francotirador OW-50' };
/** Retrato de cada modelo (`assets/optimized/weapons/<id>/preview.webp`). */
const previews = import.meta.glob<string>('../../../../assets/optimized/weapons/*/preview.{webp,png}', { eager: true, query: '?url', import: 'default' });
export const mugPreview = previews['../../../../assets/optimized/weapons/taza/preview.webp'];
export const weaponPreview = (id: WeaponId) => previews[`../../../../assets/optimized/weapons/${id}/preview.webp`] ?? previews[`../../../../assets/optimized/weapons/${id}/preview.png`];
