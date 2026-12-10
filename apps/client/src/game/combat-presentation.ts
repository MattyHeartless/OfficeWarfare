import { waterConfig } from '@office/game-config';
import { airTicks, wetLength } from '@office/simulation';
import { maps } from '@office/game-config/maps';
import { weaponCategory } from '@office/game-config';
import { networkConfig, fpsConfig, movementConfig, weaponStats } from '@office/game-config';
import { weaponAssets, weaponEffects } from '@office/game-config/weapon-assets';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Scene } from '@babylonjs/core/scene';
import type { ArenaPlayer } from '@office/protocol';
import type { CombatAudio } from './combat-audio';
import type { WeaponArsenal } from './weapon-arsenal';
import type { BulletEffects } from './bullet-effects';
import type { BoxCollider } from '@office/game-config';
import { soundBlocked } from './sound-occlusion';
import { eliminationFeed, personalElimination } from './elimination-messages';
import { DamageFeedback } from './damage-feedback';
import type { DamageFeedbackState } from './damage-feedback';
export interface CombatHUD { /** 1 = pulmones llenos. */ air: number; loadout?: ArenaPlayer['loadout']; mug: number; mugs: number; jugs: number; held: 'mug' | 'jug' | null; weapon: string; weaponId: ArenaPlayer['combat']['weapon']; magazine: number; health: number; armor: number; alive: boolean; ammo: number; reserve: number; state: string; eliminations: number; deaths: number; respawnSeconds: number; hit: boolean; protected: boolean; feed: string; deathNotice: string; damage: DamageFeedbackState | null }
/** Efectos reutilizados, independientes de la autoridad y sin colisiones. */
export class CombatPresentation {
  private stock = 0;
  private held: ArenaPlayer['combat']['held'] = null;
  /** Disparo propio: la sesión suelta ahí los residuos que caen al piso del mundo. */
  onOwnShot?: (player: ArenaPlayer) => void;
  private seen = new Map<string, { shots: number; reloads: number; deaths: number; role: string | undefined; hitTick: number; dealt: number }>();
  private hitUntil = 0;
  private feedUntil = 0;
  private feed = '';
  private previousHUD = '';
  private cursor = 0;
  private damageFeedback = new DamageFeedback();
  /** Dónde se ve el cañón del arma propia en el mundo; lo provee la sesión. */
  muzzleSource: ((weapon: ArenaPlayer['combat']['weapon']) => BoxCollider['min'] | null) | null = null;
  private impacts;
  private material: StandardMaterial;
  constructor(scene: Scene, private weapon: WeaponArsenal, private publish: (hud: CombatHUD) => void, private audio: CombatAudio, private bullets: BulletEffects) {
    this.material = new StandardMaterial('virtual-impact', scene); this.material.emissiveColor = Color3.FromHexString('#d8f39b'); this.material.disableLighting = true;
    this.impacts = Array.from({ length: 12 }, () => { const mesh = MeshBuilder.CreateSphere('virtual-impact', { diameter: 0.09, segments: 4 }, scene); mesh.material = this.material.clone('virtual-impact'); mesh.isPickable = false; mesh.setEnabled(false); return { mesh, until: 0 }; });
  }
  unlockAudio() { return this.audio.unlock(); }
  audioSnapshot() { return this.audio.snapshot(); }
  update(players: readonly ArenaPlayer[], own: ArenaPlayer, tick: number, now: number, listenerYaw = own.yaw, solids: readonly BoxCollider[] = []) {
    // El arma en mano sigue a lo que decide el servidor; al sacar una nueva se reproduce su animación de montaje.
    if (own.combat.weapon !== this.weapon.id) {
      this.audio.cancelReload();
      this.weapon.select(own.combat.weapon);
      const equip = (weaponAssets[own.combat.weapon].animations as { equip?: string }).equip;
      if (equip && this.seen.has(own.id)) this.weapon.play(equip);
    }
    const stock = own.combat.mugs + own.combat.jugs;
    if (own.combat.held && !this.held) { this.audio.cancelReload(); this.weapon.cancel(); }
    this.held = own.combat.held;
    this.weapon.hold(own.combat.held, stock < this.stock);
    this.stock = stock;
    for (const player of players) {
      const c = player.combat, before = this.seen.get(player.id), assets = weaponAssets[c.weapon];
      const melee = weaponCategory(c.weapon) === 'melee';
      const at = player.state.position, earNow = { ...own.state.position, y: own.state.position.y + movementConfig.standingHeight - fpsConfig.eyeInset };
      if (before && melee && c.shots > before.shots) {
        // Golpe del teclado: se alternan los dos; el impacto llega un instante después.
        if (player.id === own.id) this.weapon.play(c.shots % 2 ? assets.animations.fire : assets.animations.fireLast);
        this.audio.fire({ x: at.x, y: at.y + 1.2, z: at.z }, earNow, listenerYaw, player.id === own.id, c.weapon, false);
      }
      if (before && melee && c.lastShot && c.lastShot.tick !== before.hitTick && tick - c.lastShot.tick < 20) {
        const where = c.lastShot.point, wall = player.id !== own.id && soundBlocked(earNow, where, solids), pick = 1 + (c.shots % 3);
        if (c.weapon === 'ow-te-sientas') this.audio.spatial(`golpe_${1 + (c.shots % 2)}`, where, earNow, listenerYaw, wall);
        else {
          this.audio.spatial(`hit_${pick}`, where, earNow, listenerYaw, wall);
          this.audio.spatial(`keys_fall_${pick}`, where, earNow, listenerYaw, wall);
        }
        if (player.id === own.id) this.weapon.hit();
      }
      if (before && !melee && c.shots > before.shots && c.lastShot) {
        if (player.id === own.id) {
          this.weapon.play(c.ammo === 0 ? assets.animations.fireLast : assets.animations.fire);
        }
        this.bullets.fire(c.lastShot.origin, c.lastShot.point, c.lastShot.damage > 0, player.id === own.id, now, player.id === own.id ? this.muzzleSource?.(c.weapon) : null, c.weapon, c.lastShot.wet ? { length: this.wetPart(c.lastShot.origin, c.lastShot.point), speed: waterConfig.bulletSpeed } : undefined);
        const p = c.lastShot.point, item = this.impacts[this.cursor++ % this.impacts.length]!;
        item.mesh.position.set(p.x, p.y, p.z); (item.mesh.material as StandardMaterial).emissiveColor = Color3.FromHexString(weaponEffects[c.weapon].impact.flashColor); item.mesh.setEnabled(!c.lastShot.wet); item.until = now + weaponStats[c.weapon].shotVisualSeconds * 1000;
        const b = own.state.position;
        const ear = { ...b, y: b.y + (own.state.crouched ? movementConfig.crouchingHeight : movementConfig.standingHeight) - fpsConfig.eyeInset };
        this.audio.fire(c.lastShot.origin, ear, listenerYaw, player.id === own.id, c.weapon, player.id !== own.id && soundBlocked(ear, c.lastShot.origin, solids));
        // Tinta y chispas suenan al disparar; los casquillos suenan al tocar el piso (los pone la sesión).
        if (player.id === own.id) this.onOwnShot?.(player);
        if (c.weapon === 'ow-impresora') this.audio.ejection('ink', c.lastShot.origin, ear, listenerYaw, false, 200);
        else if (c.weapon === 'ow-rayo') this.audio.ejection('ray_sparks', c.lastShot.origin, ear, listenerYaw, false);
        // Última bala: la impresora se atora (suena unos instantes después; las demás armas no tienen este sonido).
        if (c.ammo === 0) this.audio.jam(c.weapon, c.lastShot.origin, ear, listenerYaw, player.id === own.id, player.id !== own.id && soundBlocked(ear, c.lastShot.origin, solids));
      }
      if (before && c.reloads > before.reloads && player.id === own.id) { this.weapon.play(c.ammo === 0 ? assets.animations.reloadEmpty : assets.animations.reload); this.audio.reload(c.weapon, c.ammo === 0); }
      else if (before && c.reloads > before.reloads) {
        // Recarga de otro jugador: se oye desde donde está, más baja si hay un muro en medio.
        const b = own.state.position, ear = { ...b, y: b.y + movementConfig.standingHeight - fpsConfig.eyeInset }, p = player.state.position, at = { x: p.x, y: p.y + 1.1, z: p.z };
        this.audio.reloadAt(c.weapon, at, ear, listenerYaw, soundBlocked(ear, at, solids));
      }
      if (before && c.deaths > before.deaths) {
        this.feed = eliminationFeed(player) + (before.role === 'hidden' ? '. Ahora también caza' : '');
        this.feedUntil = now + 3500;
      }
      this.seen.set(player.id, { shots: c.shots, reloads: c.reloads, deaths: c.deaths, role: player.role, hitTick: c.lastShot?.tick ?? -1, dealt: c.hitTick });
      // Mira en rojo: sirve igual para bala, golpe, taza o una bala que tardó en llegar por el agua.
      if (before && player.id === own.id && c.hitTick > before.dealt) this.hitUntil = now + Math.max(0.22, weaponStats[c.weapon].hitMarkerSeconds) * 1000;
    }
    for (const id of this.seen.keys()) if (!players.some((p) => p.id === id)) this.seen.delete(id);
    for (const item of this.impacts) if (item.until <= now) item.mesh.setEnabled(false);
    this.bullets.update(now, solids);
    const c = own.combat;
    const hud: CombatHUD = { air: Math.ceil(c.air / airTicks() * 20) / 20, loadout: own.loadout, mugs: c.mugs, jugs: c.jugs, held: c.held, mug: Math.max(0, Math.ceil((c.grenadeReadyTick - tick) / networkConfig.simulationHz)), weapon: weaponStats[c.weapon].name, weaponId: c.weapon, magazine: weaponStats[c.weapon].magazineSize, health: c.health, armor: c.armor, alive: c.alive, ammo: c.ammo, reserve: c.reserve, state: c.state,
      eliminations: c.eliminations, deaths: c.deaths, respawnSeconds: c.alive ? 0 : Math.max(0, Math.ceil((c.respawnTick - tick) / networkConfig.simulationHz)),
      hit: now < this.hitUntil, protected: tick < c.protectedUntilTick, feed: now < this.feedUntil ? this.feed : '', deathNotice: personalElimination(own, tick), damage: this.damageFeedback.update(own, tick, now, listenerYaw) };
    const key = JSON.stringify(hud); if (key !== this.previousHUD) { this.previousHUD = key; this.publish(hud); }
  }
  /** Cuánto del trayecto va bajo el agua. Solo los mapas con albercas mandan disparos mojados. */
  private wetPart(from: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }) {
    const d = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z }, length = Math.hypot(d.x, d.y, d.z) || 1;
    return wetLength(from, { x: d.x / length, y: d.y / length, z: d.z / length }, length, maps.balneario.water!);
  }
  reset() { this.damageFeedback.reset(); this.bullets.clear(); this.seen.clear(); this.previousHUD = ''; this.hitUntil = 0; this.feed = ''; this.feedUntil = 0; this.weapon.reset(); }
  dispose() { this.bullets.dispose(); for (const item of this.impacts) item.mesh.dispose(); this.material.dispose(); this.audio.dispose(); }
}
