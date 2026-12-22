import { waterConfig } from '@office/game-config';
import { airTicks, wetLength } from '@office/simulation';
import { maps } from '@office/game-config/maps';
import { weaponCategory } from '@office/game-config';
import { networkConfig, fpsConfig, movementConfig, weaponStats, rocketConfig } from '@office/game-config';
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
import { occlusion } from './sound-occlusion';
import { tracerEnd } from './impact';
import { ShotPredictor } from './shot-predictor';
import type { TriggerIntent } from './shot-predictor';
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
  /** Hacia dónde mira la cámara ahora mismo: el punto donde acaba la línea de tu mira. */
  aimSource?: (range: number) => { x: number; y: number; z: number } | null;
  private pendingShots: { at: number; draw: (time: number) => void }[] = [];
  /** Cuánto en el pasado se dibuja a los demás: sus balas esperan lo mismo para salir de la pose que les corresponde. */
  othersDelayMs?: () => number;
  private predictor = new ShotPredictor();
  /** Punta del cañón de otro jugador, tal como se le ve; la provee la sesión. */
  othersMuzzle?: (playerId: string) => { x: number; y: number; z: number } | null;
  /** Si tu gatillo va a producir una bala, se ve y se oye ya; el servidor confirma después dónde pegó. */
  trigger(intent: TriggerIntent, own: ArenaPlayer, canShoot: boolean, now: number, listenerYaw: number) {
    const shot = this.predictor.next(intent, own, canShoot);
    if (!shot) return;
    const assets = weaponAssets[shot.weapon], b = own.state.position;
    const ear = { ...b, y: b.y + (own.state.crouched ? movementConfig.crouchingHeight : movementConfig.standingHeight) - fpsConfig.eyeInset };
    this.weapon.play(shot.last ? assets.animations.fireLast : assets.animations.fire);
    this.audio.fire(ear, ear, listenerYaw, true, shot.weapon);
    this.onOwnShot?.(own);
    if (shot.weapon === 'ow-impresora') this.audio.ejection('ink', ear, ear, listenerYaw, 0, 200);
    else if (shot.weapon === 'ow-rayo') this.audio.ejection('ray_sparks', ear, ear, listenerYaw, 0);
    if (shot.last) this.audio.jam(shot.weapon, ear, ear, listenerYaw, true, 0);
    if (shot.weapon !== rocketConfig.weapon) this.pendingShots.push({ at: now, draw: () => { const end = this.aimSource?.(weaponStats[shot.weapon].range); if (end) this.bullets.fire(ear, end, true, true, now, this.muzzleSource?.(shot.weapon), shot.weapon); } });
  }
  /** Dibuja las balas que ya tocan; se llama después de mover cámara y personajes. */
  drawShots(time: number) {
    if (!this.pendingShots.length) return;
    const due = this.pendingShots.filter((shot) => shot.at <= time);
    this.pendingShots = this.pendingShots.filter((shot) => shot.at > time);
    for (const shot of due) shot.draw(time);
  }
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
      if (own.combat.weapon === rocketConfig.weapon && this.seen.has(own.id)) {
        const ear = { ...own.state.position, y: own.state.position.y + movementConfig.standingHeight - fpsConfig.eyeInset };
        this.audio.spatial('bazooka_sacar', ear, ear, listenerYaw, 0);
      }
    }
    const stock = own.combat.mugs + own.combat.jugs;
    if (own.combat.held && !this.held) { this.audio.cancelReload(); this.weapon.cancel(); }
    this.held = own.combat.held;
    this.weapon.hold(own.combat.held, stock < this.stock);
    this.stock = stock;
    // Lo que se ve sigue al servidor: si el cargador está lleno (reapariste, otra ronda), el teclado trae todas sus teclas.
    if (own.combat.ammo === weaponStats[own.combat.weapon].magazineSize) this.weapon.matchFullAmmo();
    for (const player of players) {
      const c = player.combat, before = this.seen.get(player.id), assets = weaponAssets[c.weapon];
      const melee = weaponCategory(c.weapon) === 'melee';
      const at = player.state.position, earNow = { ...own.state.position, y: own.state.position.y + movementConfig.standingHeight - fpsConfig.eyeInset };
      if (before && melee && c.shots > before.shots) {
        // Golpe del teclado: se alternan los dos; el impacto llega un instante después.
        if (player.id === own.id) this.weapon.play(c.shots % 2 ? assets.animations.fire : assets.animations.fireLast);
        this.audio.fire({ x: at.x, y: at.y + 1.2, z: at.z }, earNow, listenerYaw, player.id === own.id, c.weapon, player.id === own.id ? 0 : occlusion(earNow, { x: at.x, y: at.y + 1.2, z: at.z }, solids));
      }
      if (before && melee && c.lastShot && c.lastShot.tick !== before.hitTick && tick - c.lastShot.tick < 20) {
        const where = c.lastShot.point, wall = player.id === own.id ? 0 : occlusion(earNow, where, solids), pick = 1 + (c.shots % 3);
        if (c.weapon === 'ow-te-sientas') this.audio.spatial(`golpe_${1 + (c.shots % 2)}`, where, earNow, listenerYaw, wall);
        else {
          this.audio.spatial(`hit_${pick}`, where, earNow, listenerYaw, wall);
          this.audio.spatial(`keys_fall_${pick}`, where, earNow, listenerYaw, wall);
        }
        if (player.id === own.id) this.weapon.hit();
      }
      // Tus disparos adelantados ya se vieron y oyeron: de su confirmación solo falta la marca.
      const unseen = before && !melee && c.shots > before.shots ? player.id === own.id ? this.predictor.confirm(c.shots - before.shots) : c.shots - before.shots : 0;
      // La bazooka no deja marca ni traza: su cohete lo dibuja `rocket-effects`.
      const rocket = c.weapon === rocketConfig.weapon;
      if (before && !melee && !rocket && c.shots > before.shots && c.lastShot && !unseen) {
        const p = c.lastShot.point, item = this.impacts[this.cursor++ % this.impacts.length]!;
        item.mesh.position.set(p.x, p.y, p.z); (item.mesh.material as StandardMaterial).emissiveColor = Color3.FromHexString(weaponEffects[c.weapon].impact.flashColor); item.mesh.setEnabled(!c.lastShot.wet); item.until = now + weaponStats[c.weapon].shotVisualSeconds * 1000;
        if (!c.lastShot.wet && c.lastShot.damage <= 0) this.bullets.impact(c.lastShot.origin, p, c.weapon, now, solids);
      }
      if (unseen && c.lastShot) {
        if (player.id === own.id) {
          this.weapon.play(c.ammo === 0 ? assets.animations.fireLast : assets.animations.fire);
        }
        // Las balas se dibujan cuando cámara y personajes ya están en su sitio, para que salgan del cañón que se ve.
        // Las tuyas además van hacia tu mira de ahora: la confirmación llega tarde y, si girabas, salían chuecas.
        const shot = c.lastShot, weapon = c.weapon, mine = player.id === own.id;
        const draw = (time: number) => {
          const muzzle = mine ? this.muzzleSource?.(weapon) : this.othersMuzzle?.(player.id);
          const end = shot.wet ? null : mine ? this.aimSource?.(weaponStats[weapon].range) : muzzle ? tracerEnd(muzzle, shot.origin, shot.point, solids) : null;
          this.bullets.fire(shot.origin, shot.point, shot.damage > 0, mine, time, muzzle, weapon, shot.wet ? { length: this.wetPart(shot.origin, shot.point), speed: waterConfig.bulletSpeed } : undefined, end);
        };
        if (!rocket) this.pendingShots.push({ at: mine ? now : now + (this.othersDelayMs?.() ?? 0), draw });
        const p = c.lastShot.point, item = this.impacts[this.cursor++ % this.impacts.length]!;
        item.mesh.position.set(p.x, p.y, p.z); (item.mesh.material as StandardMaterial).emissiveColor = Color3.FromHexString(weaponEffects[c.weapon].impact.flashColor); item.mesh.setEnabled(!rocket && !c.lastShot.wet); item.until = now + weaponStats[c.weapon].shotVisualSeconds * 1000;
        const b = own.state.position;
        const ear = { ...b, y: b.y + (own.state.crouched ? movementConfig.crouchingHeight : movementConfig.standingHeight) - fpsConfig.eyeInset };
        const walls = player.id === own.id ? 0 : occlusion(ear, c.lastShot.origin, solids), stats = weaponStats[c.weapon];
        if (stats.fireType !== 'auto') this.audio.fire(c.lastShot.origin, ear, listenerYaw, player.id === own.id, c.weapon, walls);
        else {
          // En ráfaga puede llegar más de un disparo en el mismo aviso: suenan todos, cada uno a su tiempo.
          const every = Math.round(networkConfig.simulationHz / stats.shotsPerSecond);
          for (let back = Math.min(3, unseen) - 1; back >= 0; back--)
            this.audio.fire(c.lastShot.origin, ear, listenerYaw, player.id === own.id, c.weapon, walls, { shooter: player.id, seconds: (c.lastShot.tick - back * every) / networkConfig.simulationHz });
        }
        // Tinta y chispas suenan al disparar; los casquillos suenan al tocar el piso (los pone la sesión).
        if (player.id === own.id) this.onOwnShot?.(player);
        if (c.weapon === 'ow-impresora') this.audio.ejection('ink', c.lastShot.origin, ear, listenerYaw, 0, 200);
        else if (c.weapon === 'ow-rayo') this.audio.ejection('ray_sparks', c.lastShot.origin, ear, listenerYaw, 0);
        // Última bala: la impresora se atora (suena unos instantes después; las demás armas no tienen este sonido).
        if (c.ammo === 0) this.audio.jam(c.weapon, c.lastShot.origin, ear, listenerYaw, player.id === own.id, player.id === own.id ? 0 : occlusion(ear, c.lastShot.origin, solids));
      }
      if (before && c.reloads > before.reloads && player.id === own.id) { this.weapon.play(c.ammo === 0 ? assets.animations.reloadEmpty : assets.animations.reload); this.audio.reload(c.weapon, c.ammo === 0); }
      else if (before && c.reloads > before.reloads) {
        // Recarga de otro jugador: se oye desde donde está, más baja si hay un muro en medio.
        const b = own.state.position, ear = { ...b, y: b.y + movementConfig.standingHeight - fpsConfig.eyeInset }, p = player.state.position, at = { x: p.x, y: p.y + 1.1, z: p.z };
        this.audio.reloadAt(c.weapon, at, ear, listenerYaw, occlusion(ear, at, solids));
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
