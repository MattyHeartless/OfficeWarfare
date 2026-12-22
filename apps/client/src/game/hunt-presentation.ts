import { getBindings, keyLabel } from './key-bindings';
import { whistleMark } from './whistle-direction';
import type { WhistleMark } from './whistle-direction';
import { networkConfig } from '@office/game-config';
import { huntConfig, defaultHuntSettings } from '@office/game-config/prop-hunt';
import type { ArenaPlayer, HuntState } from '@office/protocol';
import { aimedProp, maxHealthOf, noiseOffset, propTypes } from '@office/simulation';
import type { BoxCollider } from '@office/game-config';
import type { MapId } from '@office/game-config/maps';

const files = import.meta.glob('../../../../assets/optimized/environments/prop-hunt/sonidos/*.wav', { query: '?url', import: 'default', eager: true }) as Record<string, string>;

export interface HuntHUD {
  phase: HuntState['phase']; seconds: number;
  /** Segundos para la siguiente pista sonora; null si no va a sonar otra. */
  whistle: number | null;
  /** Flechas hacia donde acaba de silbar alguien; solo para quien caza. */
  marks: WhistleMark[]; role: 'hunter' | 'hidden'; hiddenLeft: number; players: number;
  health: number; maxHealth: number; alive: boolean; disguise: string | null; frozen: boolean;
  changesLeft: number | null; clonesLeft: number; hint: string; winner: HuntState['winner']; lastFound: string | null;
  found: number; total: number; round: number; rounds: number;
  roster: { id: string; name: string; role: 'hunter' | 'hidden'; found: boolean; finds: number; points: number; me: boolean }[];
}

/** Textos y sonidos del modo a partir del estado oficial. No decide nada. */
export class HuntPresentation {
  private previousHUD = '';
  private noises = new Map<string, number>();
  private heard = new Map<string, { x: number; z: number; tick: number }>();
  private roles = new Map<string, string | undefined>();
  private ownProp: string | null = null;
  private clones = new Map<number, { x: number; y: number; z: number }>();
  private audio = Array.from({ length: 4 }, () => new Audio());
  private cursor = 0;
  private enabled = false;
  constructor(private readonly publish: (hud: HuntHUD) => void, private readonly mapId: MapId = 'office-tower-props',
    /** Hace sonar la pista desde el punto del mapa donde está quien se esconde. */
    private readonly noiseAt: (name: string, source: { x: number; y: number; z: number }) => void = () => {}) {}
  enableAudio() { this.enabled = true; }

  private play(name: string, volume: number) {
    if (!this.enabled || volume < 0.03) return;
    const url = Object.entries(files).find(([path]) => path.endsWith(`/${name}.wav`))?.[1];
    if (!url) return;
    const audio = this.audio[this.cursor++ % this.audio.length]!;
    audio.pause(); audio.src = url; audio.volume = Math.min(0.8, volume);
    void audio.play().catch((error: unknown) => console.warn('No se pudo reproducir un sonido.', error instanceof Error ? error.name : typeof error));
  }

  update(hunt: HuntState, players: readonly ArenaPlayer[], own: ArenaPlayer, tick: number, yaw: number, pitch: number, solids: () => readonly BoxCollider[], match?: { round: number; rounds: number; huntSeconds: number }) {
    const listener = own.state.position;
    for (const player of players) {
      const noise = player.noiseTick ?? 0, before = this.noises.get(player.id);
      if (before !== undefined && noise > before) {
        const p = player.state.position;
        this.noiseAt('delator_silbido', { x: p.x, y: p.y + 0.6, z: p.z });
        this.heard.set(player.id, { x: p.x, z: p.z, tick: noise });
      }
      this.noises.set(player.id, noise);
      if (this.roles.get(player.id) === 'hidden' && player.role === 'hunter' && hunt.phase !== 'waiting' && hunt.phase !== 'hiding') this.play('encontrado', 0.6);
      this.roles.set(player.id, player.role);
    }
    // Un clon que desaparece con la cacería en marcha es que lo deshicieron: se oye como un cambio de disfraz.
    const alive = new Map(hunt.clones.map((c) => [c.id, c.position]));
    if (hunt.phase === 'hunting') for (const [id, p] of this.clones) if (!alive.has(id)) this.play('transformar', 0.6 / (1 + Math.hypot(p.x - listener.x, p.y - listener.y, p.z - listener.z) * 0.18));
    this.clones = alive;
    const prop = own.disguise?.prop ?? null;
    if (prop && prop !== this.ownProp) this.play('transformar', 0.6);
    this.ownProp = prop;

    const role = own.role ?? 'hidden';
    const changesLeft = hunt.phase === 'hunting' && role === 'hidden' ? Math.max(0, huntConfig.maxChanges - (own.changes ?? 0)) : null;
    let hint = '';
    if (role === 'hidden' && own.combat.alive && hunt.phase !== 'ended') {
      const target = aimedProp(own, yaw, pitch, hunt.seed, solids(), this.mapId);
      if (target) hint = changesLeft === 0 ? 'Ya no te quedan cambios' : `${keyLabel(getBindings().transform)}: convertirte en ${propTypes.get(target.prop)!.nombre.toLowerCase()}`;
    }
    const marks: WhistleMark[] = [];
    for (const [id, at] of this.heard) {
      const mark = role === 'hunter' && own.combat.alive && hunt.phase === 'hunting' ? whistleMark(id, at, listener, yaw, Math.max(0, tick - at.tick) / networkConfig.simulationHz) : null;
      if (mark) marks.push(mark); else this.heard.delete(id);
    }
    const found = players.filter(p => p.found).length;
    // La misma cuenta que hace el servidor: suena cada `noiseSeconds` desde que empezó la cacería.
    const hz = networkConfig.simulationHz, every = huntConfig.noiseSeconds * hz, left = hunt.endsTick - tick;
    const elapsed = (match?.huntSeconds ?? defaultHuntSettings.huntSeconds) * hz - left;
    // Quien se esconde cuenta hasta su turno; quien caza, hasta que empieza la siguiente tanda.
    const offset = role === 'hidden' ? noiseOffset(players, own.id) : 0;
    const next = elapsed < every + offset ? every + offset - elapsed : every - ((elapsed - offset) % every);
    const whistle = hunt.phase === 'hunting' && next < left ? Math.ceil(next / hz) : null;
    const hud: HuntHUD = {
      found, total: found + players.filter(p => p.role === 'hidden').length, round: match?.round ?? 0, rounds: match?.rounds ?? 0,
      roster: players.map(p => ({ id: p.id, name: p.name, role: p.role ?? 'hidden', found: p.found ?? false, finds: p.combat.eliminations, points: p.points ?? 0, me: p.id === own.id })),
      phase: hunt.phase, whistle, marks, seconds: hunt.endsTick ? Math.max(0, Math.ceil((hunt.endsTick - tick) / networkConfig.simulationHz)) : 0,
      role, hiddenLeft: players.filter(p => p.role === 'hidden').length, players: players.length,
      health: own.combat.health, maxHealth: maxHealthOf(own), alive: own.combat.alive,
      disguise: prop ? propTypes.get(prop)!.nombre : null, frozen: own.disguise?.frozen ?? false,
      changesLeft, clonesLeft: Math.max(0, huntConfig.maxClones - (own.clonesUsed ?? 0)), hint, winner: hunt.winner, lastFound: hunt.lastFound
    };
    const key = JSON.stringify(hud);
    if (key !== this.previousHUD) { this.previousHUD = key; this.publish(hud); }
  }
  reset() { this.previousHUD = ''; this.noises.clear(); this.heard.clear(); this.roles.clear(); this.clones.clear(); this.ownProp = null; }
  dispose() { for (const audio of this.audio) { audio.pause(); audio.removeAttribute('src'); audio.load(); } }
}
