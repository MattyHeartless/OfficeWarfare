import { networkConfig, weaponSlots, weaponStats } from '@office/game-config';
import type { ArenaPlayer } from '@office/protocol';

export interface TriggerIntent { fire: boolean; reload: boolean; aim: boolean; sprint: boolean; slot: number; grenade: boolean; jug: boolean; draw: boolean }
/** Un disparo propio que se muestra ya, sin esperar al servidor. */
export interface PredictedShot { weapon: ArenaPlayer['combat']['weapon']; last: boolean }

/** Pasos que se espera la confirmación; después se olvida (el servidor no llegó a disparar). */
const patience = networkConfig.simulationHz * 1.5;

/**
 * Decide, con las mismas reglas del servidor, cuándo tu gatillo va a producir una bala, para enseñarla al
 * instante. No decide daño ni munición: solo lo que ves y oyes. Cuando llega la confirmación se descuenta,
 * así nada suena dos veces; y lo que no se adivinó se muestra como antes.
 */
export class ShotPredictor {
  private step = 0;
  private readyStep = 0;
  private held = false;
  private weapon: string | null = null;
  /** Paso en que se mostró cada disparo que el servidor aún no confirma. */
  private waiting: number[] = [];

  /** Una vez por paso fijo, con la misma entrada que se envía. `canShoot` = el modo permite disparar ahora. */
  next(intent: TriggerIntent, own: Pick<ArenaPlayer, 'combat' | 'loadout' | 'owned'>, canShoot: boolean): PredictedShot | null {
    const c = own.combat, w = weaponStats[c.weapon];
    this.step++;
    if (c.weapon !== this.weapon) { this.weapon = c.weapon; this.waiting = []; }
    this.waiting = this.waiting.filter((at) => this.step - at < patience);
    const pressed = w.fireType === 'auto' ? intent.fire : intent.fire && !this.held;
    this.held = intent.fire;
    // Recargar o cambiar de arma tarda en confirmarse: mientras tanto no se adivina nada.
    const usable = own.loadout ?? own.owned, wanted = weaponSlots[intent.slot - 1];
    const switching = !!wanted && wanted !== c.weapon && (!usable || usable.includes(wanted));
    if (switching || intent.grenade || intent.jug || intent.draw || (intent.reload && c.ammo < w.magazineSize && c.reserve > 0)) {
      this.readyStep = Math.max(this.readyStep, this.step + networkConfig.simulationHz / 2); return null;
    }
    if (!canShoot || !c.alive || c.held || ('melee' in w && w.melee) || c.state === 'Reloading' || c.state === 'Equipping') return null;
    const left = c.ammo - this.waiting.length;
    if (!pressed || left <= 0 || (intent.sprint && !intent.aim) || this.step < this.readyStep) return null;
    this.readyStep = this.step + Math.ceil(networkConfig.simulationHz / w.shotsPerSecond);
    this.waiting.push(this.step);
    return { weapon: c.weapon, last: left === 1 };
  }
  /** El servidor confirmó `count` disparos tuyos; devuelve cuántos no se habían mostrado. */
  confirm(count: number): number {
    const shown = Math.min(count, this.waiting.length);
    this.waiting.splice(0, shown);
    return count - shown;
  }
}
