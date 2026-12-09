import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { weaponSlots, initialWeaponId } from '@office/game-config';
import type { WeaponId } from '@office/game-config';
import { createWeaponModel } from './weapon-model';
import type { WeaponModel } from './weapon-model';

/** Todas las armas cargadas; solo la que está en mano se anima y se dibuja. */
export async function createWeaponArsenal(engine: AbstractEngine) {
  const models = {} as Record<WeaponId, WeaponModel>;
  try { for (const id of weaponSlots) models[id] = await createWeaponModel(engine, id); }
  catch (error) { for (const model of Object.values(models)) model.dispose(); throw error; }
  let current: WeaponId = initialWeaponId;
  return {
    get id() { return current; },
    select(id: WeaponId) { if (id === current) return; models[current].reset(); current = id; models[id].reset(); },
    play: (name: string) => models[current].play(name),
    reset: () => models[current].reset(),
    snapshot: () => models[current].snapshot(),
    muzzleView: () => models[current].muzzleView(),
    metrics: () => models[current].metrics(),
    render: (dt: number, speed: number, aiming: boolean, sprinting: boolean) => models[current].render(dt, speed, aiming, sprinting),
    dispose: () => { for (const model of Object.values(models)) model.dispose(); }
  };
}
export type WeaponArsenal = Awaited<ReturnType<typeof createWeaponArsenal>>;
