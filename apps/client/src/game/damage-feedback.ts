import { networkConfig } from '@office/game-config';
import type { ArenaPlayer } from '@office/protocol';

export interface DamageFeedbackState { opacity: number; angle: number | null; label: string }
const durationMs = 1200;
const labels = ['Daño de frente', 'Daño por delante, a la derecha', 'Daño desde la derecha', 'Daño por detrás, a la derecha', 'Daño por detrás', 'Daño por detrás, a la izquierda', 'Daño desde la izquierda', 'Daño por delante, a la izquierda'];

/** Solo presentación. El tiempo se recibe del render y nunca modifica salud ni movimiento. */
export class DamageFeedback {
  private key = '';
  private startedAt = -Infinity;
  reset() { this.key = ''; this.startedAt = -Infinity; }
  update(player: Pick<ArenaPlayer, 'state' | 'combat'>, tick: number, now: number, yaw: number): DamageFeedbackState | null {
    const damage = player.combat.lastDamage;
    if (!damage) { this.reset(); return null; }
    const key = JSON.stringify(damage);
    if (key !== this.key) {
      this.key = key;
      this.startedAt = now - Math.max(0, tick - damage.tick) * 1000 / networkConfig.simulationHz;
    }
    const remaining = 1 - (now - this.startedAt) / durationMs;
    if (remaining <= 0) return null;
    // Ocho niveles bastan para el desvanecido del HUD; React no recibe cambios en cada cuadro.
    const opacity = Math.ceil(Math.min(1, remaining) * 8) / 8 * (0.35 + Math.min(1, damage.amount / 100) * 0.45);
    const dx = damage.origin.x - player.state.position.x, dz = damage.origin.z - player.state.position.z;
    if (Math.hypot(dx, dz) < 0.1) return { opacity, angle: null, label: 'Daño cercano' };
    const radians = Math.atan2(dx, dz) - yaw;
    const angle = Math.round(Math.atan2(Math.sin(radians), Math.cos(radians)) * 180 / Math.PI / 5) * 5;
    const sector = ((Math.round(angle / 45) % 8) + 8) % 8;
    return { opacity, angle, label: labels[sector]! };
  }
}
