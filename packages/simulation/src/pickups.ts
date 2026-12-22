import { networkConfig, pickupConfig, weaponStats } from '@office/game-config';
import type { PickupKind, WeaponId } from '@office/game-config';
import type { ArenaPlayer } from '@office/protocol';

type Vec = { x: number; y: number; z: number };

/** Armas recogidas del piso que no eran de su equipo: se pierden al morir o al reiniciar. */
const found = new WeakMap<ArenaPlayer, WeaponId[]>();
export function dropFound(player: ArenaPlayer) {
  const extra = found.get(player);
  if (!extra) return;
  found.delete(player);
  if (player.loadout) player.loadout = player.loadout.filter((id) => !extra.includes(id));
}

/**
 * Dónde puede aparecer cada recogible: puntos libres del mapa (los de aparición de jugadores),
 * repartidos por clase para que chalecos, tazas y botiquines no caigan en el mismo lugar.
 */
export function pickupSpots(kind: PickupKind, spawns: readonly Vec[], tower: boolean): Vec[] {
  // Las armas pueden salir en cualquier punto de aparición.
  if (kind === 'sniper' || kind === 'bazooka') return spawns.map((p) => ({ x: p.x, y: p.y, z: p.z }));
  const classes: Record<Exclude<PickupKind, 'sniper' | 'bazooka'>, readonly number[]> = tower
    ? { vest: [0], mug: [1], medkit: [3], jug: [2] } : { vest: [3, 6], mug: [4, 7], medkit: [5, 2], jug: [1, 0] };
  const modulo = tower ? 4 : spawns.length;
  return spawns.filter((_, index) => classes[kind].includes(index % modulo)).map((p) => ({ x: p.x, y: p.y, z: p.z }));
}

export const mulberry = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/**
 * Recogibles en el piso de un mismo tipo. Hay pocos a la vez (`maxActive`): al recogerse uno, otro aparece
 * en un punto distinto tras `respawnSeconds`. Solo estado; no dibuja nada.
 */
export class PickupSystem {
  private spots: Vec[] = [];
  private active = new Set<number>();
  private respawnAt: number[] = [];
  private random: () => number;
  constructor(readonly kind: PickupKind, seed = 1) { this.random = mulberry(seed * 31 + kind.length); }
  reset(spots: Vec[]) {
    this.spots = spots; this.active.clear(); this.respawnAt = [];
    for (let i = 0; i < Math.min(pickupConfig[this.kind].maxActive, spots.length); i++) this.activateOne();
  }
  get positions(): readonly Vec[] { return this.spots; }
  /** true = el recogible está en su lugar. */
  list(): boolean[] { return this.spots.map((_, i) => this.active.has(i)); }
  private activateOne() {
    const free = this.spots.map((_, i) => i).filter((i) => !this.active.has(i));
    if (free.length) this.active.add(free[Math.floor(this.random() * free.length)]!);
  }
  /** Lo que pasa cuando alguien lo recoge; devuelve false si no le sirve (por ejemplo, ya tiene todo). */
  private apply(player: ArenaPlayer, tick: number): boolean {
    const c = player.combat, cfg = pickupConfig[this.kind];
    if (this.kind === 'sniper' || this.kind === 'bazooka') return this.giveWeapon(player, pickupConfig[this.kind].weapon);
    if (this.kind === 'vest') { if (c.armor >= cfg.amount) return false; c.armor = cfg.amount; }
    else if (this.kind === 'medkit') { if (c.health >= 100) return false; c.health = Math.min(100, c.health + cfg.amount); }
    else if (this.kind === 'jug') { if (c.jugs >= pickupConfig.jug.cap) return false; c.jugs++; }
    else { if (c.mugs >= pickupConfig.mug.cap) return false; c.mugs++; c.grenadeReadyTick = c.mugs >= pickupConfig.mug.cap ? 0 : c.grenadeReadyTick || tick + Math.ceil(pickupConfig.mug.rechargeSeconds * networkConfig.simulationHz); }
    return true;
  }
  /** La suma al equipo (o la rellena de munición). false si ya la tiene llena. */
  private giveWeapon(player: ArenaPlayer, id: WeaponId): boolean {
    const c = player.combat, stats = weaponStats[id], inHand = c.weapon === id;
    const mine = !player.loadout || player.loadout.includes(id);
    const now = inHand ? { ammo: c.ammo, reserve: c.reserve } : c.stash[id];
    if (mine && now.ammo >= stats.magazineSize && now.reserve >= stats.reserveAmmo) return false;
    if (player.loadout && !mine) { player.loadout = [...player.loadout, id]; found.set(player, [...(found.get(player) ?? []), id]); }
    const full = { ammo: stats.magazineSize, reserve: stats.reserveAmmo };
    c.stash = { ...c.stash, [id]: full };
    if (inHand) { c.ammo = full.ammo; c.reserve = full.reserve; }
    return true;
  }
  step(players: readonly ArenaPlayer[], tick: number) {
    const cfg = pickupConfig[this.kind];
    // Los que ya tocaba que reaparecieran.
    this.respawnAt = this.respawnAt.filter((at) => { if (tick < at) return true; this.activateOne(); return false; });
    for (const index of [...this.active]) {
      const spot = this.spots[index]!;
      for (const player of players) {
        const c = player.combat, p = player.state.position;
        if (!c.alive || !player.connected) continue;
        if (Math.hypot(p.x - spot.x, p.z - spot.z) > cfg.pickupRadius || p.y - spot.y < -0.5 || p.y - spot.y > 2) continue;
        if (!this.apply(player, tick)) continue;
        this.active.delete(index); this.respawnAt.push(tick + Math.ceil(cfg.respawnSeconds * networkConfig.simulationHz));
        break;
      }
    }
  }
}
