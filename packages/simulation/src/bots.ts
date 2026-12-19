import { neutralInput } from '@office/protocol';
import type { ArenaPlayer, PlayerInput } from '@office/protocol';
import { networkConfig } from '@office/game-config';
import { botConfig } from '@office/game-config/payroll';
import { nominaData } from '@office/game-config/nomina-data';
import { characterCatalog, characterCategories, defaultCharacterLook, skinColors } from '@office/game-config/characters';
import type { CharacterLook } from '@office/game-config/characters';
import type { PayrollRun } from './payroll';

const ticks = (seconds: number) => Math.ceil(seconds * networkConfig.simulationHz);

/** Generador con semilla: la simulación no usa azar del sistema. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Un aspecto cualquiera para un bot (con la semilla que se le da, para que sea repetible). */
export function botLook(seed: number): CharacterLook {
  const random = seeded(seed);
  const look: CharacterLook = { ...defaultCharacterLook, colores: { piel: skinColors[Math.floor(random() * skinColors.length)]! } };
  for (const category of characterCategories) { const pieces = characterCatalog[category]; look[category] = pieces[Math.floor(random() * pieces.length)]!.id; }
  return look;
}

/** Lo que recuerda cada bot entre un paso y el siguiente. */
interface Mind {
  /** Cuánto tarda en frenar tras la señal, en pasos de simulación. */
  reaction: number;
  /** Desde cuándo está en marcha la señal de frenar (null = se puede correr). */
  signalSince: number | null;
  /** Cuánto tarda en volver a correr cuando ya se puede. */
  restart: number;
  /** Cuándo vuelve a correr, si ya se pudo. */
  resumeAt: number;
  /** Si está gastando stamina corriendo con Shift; se detiene al quedarse sin fuerzas y vuelve cuando recupera. */
  sprinting: boolean;
  /** Con cuánta stamina deja de correr y con cuánta vuelve a correr. */
  lowAt: number; highAt: number;
  x: number; z: number;
  /** Pasos seguidos sin avanzar (chocó con algo) y el rodeo que está haciendo. */
  stuck: number; dodge: -1 | 0 | 1; dodgeUntil: number;
}

/**
 * Los bots de «Corre por tu nómina»: corren a la meta mientras Omino-Pal canta y se quedan quietos cuando mira, como haría una persona.
 * Cada bot tiene su reacción: unos frenan casi de inmediato y otros, torpes, tarde, así que en cada vuelta caen algunos.
 * Solo producen entradas (como si fueran teclas): quien decide qué pasa con ellos es la simulación, igual que con cualquiera.
 */
export class BotDriver {
  private readonly minds = new Map<string, Mind>();
  private readonly random: () => number;
  constructor(seed: number) { this.random = seeded(seed ^ 0x5bd1e995); }

  remove(id: string) { this.minds.delete(id); }
  clear() { this.minds.clear(); }

  private between([low, high]: readonly [number, number]) { return low + this.random() * (high - low); }
  private mind(player: ArenaPlayer): Mind {
    let mind = this.minds.get(player.id);
    if (!mind) {
      const sloppy = this.random() < botConfig.sloppyShare;
      mind = { reaction: ticks(this.between(sloppy ? botConfig.sloppyReactionSeconds : botConfig.reactionSeconds)), signalSince: null,
        restart: ticks(this.between([0.1, 0.5])), resumeAt: 0, sprinting: true, lowAt: 0.05 + this.random() * 0.2, highAt: 0.55 + this.random() * 0.4,
        x: player.state.position.x, z: player.state.position.z, stuck: 0, dodge: 0, dodgeUntil: 0 };
      this.minds.set(player.id, mind);
    }
    return mind;
  }

  /** Las entradas de este paso: una por bot vivo que todavía no cruzó la meta. */
  inputs(players: readonly ArenaPlayer[], run: PayrollRun, tick: number): Map<string, PlayerInput> {
    const out = new Map<string, PlayerInput>(), s = run.state;
    // La señal de frenar: terminó la canción (se nota antes de que Omino-Pal se voltee) o ya está mirando.
    const stop = s.phase === 'watching' || (s.phase === 'singing' && tick >= s.phaseTick + s.songTicks);
    const half = nominaData.ancho / 2 - 1.5;
    for (const player of players) {
      if (!player.bot) continue;
      const input = neutralInput(player.lastProcessedSequence + 1, player.yaw, player.pitch);
      out.set(player.id, input);
      if (!player.combat.alive || s.phase === 'intermission' || s.crossed.includes(player.id)) continue;
      const mind = this.mind(player), p = player.state.position;
      if (stop) { mind.signalSince ??= tick; mind.resumeAt = 0; }
      else if (mind.signalSince !== null) { mind.signalSince = null; mind.resumeAt = tick + mind.restart; }
      // Quieto: ya reaccionó a la señal, o todavía no se anima a volver a correr.
      const frozen = mind.signalSince !== null ? tick >= mind.signalSince + mind.reaction : tick < mind.resumeAt;
      if (frozen) { mind.stuck = 0; mind.x = p.x; mind.z = p.z; continue; }
      // Rumbo a la meta, sin salirse del campo.
      let moveX = p.x > half ? -1 : p.x < -half ? 1 : 0, moveZ = 1, jump = false;
      // Si choca con algo y no avanza, lo rodea por un lado un momento y a veces salta.
      const moved = Math.hypot(p.x - mind.x, p.z - mind.z);
      mind.stuck = moved < 0.03 ? mind.stuck + 1 : Math.max(0, mind.stuck - 2);
      mind.x = p.x; mind.z = p.z;
      if (mind.stuck >= 4 && tick >= mind.dodgeUntil) {
        mind.dodge = p.x > half * 0.7 ? -1 : p.x < -half * 0.7 ? 1 : this.random() < 0.5 ? -1 : 1;
        mind.dodgeUntil = tick + ticks(0.4 + this.random() * 0.8); mind.stuck = 0;
      }
      if (tick < mind.dodgeUntil) { moveX = mind.dodge; moveZ = 0.5; jump = this.random() < 0.05; }
      // Corre con Shift mientras le quede aire (stamina) y descansa un poco cuando se acaba.
      const stamina = player.state.stamina ?? 1;
      if (mind.sprinting && (stamina < mind.lowAt || player.state.tired)) mind.sprinting = false;
      else if (!mind.sprinting && stamina > mind.highAt) mind.sprinting = true;
      Object.assign(input, { moveX, moveZ, jump, sprint: mind.sprinting });
    }
    return out;
  }
}
