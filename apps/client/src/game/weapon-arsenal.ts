import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { weaponSlots, initialWeaponId } from '@office/game-config';
import type { WeaponId } from '@office/game-config';
import { createWeaponModel } from './weapon-model';
import { createThrowableView } from './throwable-view';
import type { Throwable } from './throwable-view';
import type { WeaponModel } from './weapon-model';

/** Todas las armas cargadas; solo la que está en mano se anima y se dibuja. */
export async function createWeaponArsenal(engine: AbstractEngine) {
  const models = {} as Record<WeaponId, WeaponModel>;
  try { for (const id of weaponSlots) models[id] = await createWeaponModel(engine, id); }
  catch (error) { for (const model of Object.values(models)) model.dispose(); throw error; }
  const hand = await createThrowableView(engine);
  let current: WeaponId = initialWeaponId;
  // Cambio de arma: la anterior baja y la nueva sube. Cabe dentro del tiempo en que el servidor aún no deja disparar.
  const lowerSeconds = 0.1, raiseSeconds = 0.22;
  let outgoing: WeaponId | null = null, swap = lowerSeconds + raiseSeconds, wasHolding = false;
  return {
    get id() { return current; },
    select(id: WeaponId) {
      if (id === current) return;
      // Si ya iba bajando una, esa sigue siendo la que se ve; si no, baja la que estaba en la mano.
      if (!(outgoing && swap < lowerSeconds)) { outgoing = current; swap = 0; }
      models[current].reset(); current = id; models[id].reset();
    },
    play: (name: string) => models[current].play(name),
    hit: () => models[current].hit(),
    matchFullAmmo: () => models[current].matchFullAmmo(),
    hold: (kind: Throwable | null, thrown: boolean) => hand.hold(kind, thrown),
    /** Al reaparecer: el cargador viene lleno, así que el teclado recupera todas sus teclas aunque no sea el arma en mano. */
    reset: () => { hand.reset(); models[current].reset(); for (const model of Object.values(models)) model.refillKeys(); },
    /** Corta la animación del arma en mano (por ejemplo, una recarga) sin tocar el arrojable. */
    cancel: () => models[current].reset(),
    snapshot: () => models[current].snapshot(),
    muzzleView: () => models[current].muzzleView(),
    metrics: () => models[current].metrics(),
    // Con un arrojable en la mano se dibuja ese en lugar del arma.
    render: (dt: number, speed: number, aiming: boolean, sprinting: boolean) => {
      if (hand.active) { wasHolding = true; hand.render(dt, speed); return; }
      // Al soltar o guardar el arrojable, el arma vuelve subiendo.
      if (wasHolding) { wasHolding = false; outgoing = null; swap = lowerSeconds; }
      swap = Math.min(lowerSeconds + raiseSeconds, swap + dt);
      if (outgoing && swap < lowerSeconds) { models[outgoing].render(dt, speed, false, false, (swap / lowerSeconds) ** 2); return; }
      const rise = Math.min(1, Math.max(0, (swap - lowerSeconds) / raiseSeconds));
      models[current].render(dt, speed, aiming, sprinting, (1 - rise) ** 3);
    },
    dispose: () => { hand.dispose(); for (const model of Object.values(models)) model.dispose(); }
  };
}
export type WeaponArsenal = Awaited<ReturnType<typeof createWeaponArsenal>>;
