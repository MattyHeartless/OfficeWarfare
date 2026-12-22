import { Scene } from '@babylonjs/core/scene';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import { registerBuiltInLoaders } from '@babylonjs/loaders/dynamic';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { pickupConfig } from '@office/game-config';
import type { PickupKind } from '@office/game-config';
import vestUrl from '../../../../assets/optimized/effects/chaleco.glb?url';
import medkitUrl from '../../../../assets/optimized/effects/botiquin.glb?url';
import jugUrl from '../../../../assets/optimized/effects/garrafon/OWGarrafon.glb?url';
import { mugModelUrl as mugUrl, weaponResourceUrls } from '../assets/weapon-resources';

type Vec3 = { x: number; y: number; z: number };
const models: Record<PickupKind, { url: string; scale: number }> = {
  vest: { url: vestUrl, scale: 1 }, medkit: { url: medkitUrl, scale: 1.1 }, mug: { url: mugUrl, scale: 3 }, jug: { url: jugUrl, scale: 1 },
  sniper: { url: weaponResourceUrls['ow-50'], scale: 1 }, bazooka: { url: weaponResourceUrls['ow-bazooka'], scale: 1 }
};

/** Recogibles flotando y dando vueltas sobre el piso (chalecos, tazas, botiquines). Solo presentación: el servidor decide quién los recoge. */
export async function createPickupEffects(scene: Scene) {
  registerBuiltInLoaders();
  const containers = {} as Record<PickupKind, AssetContainer>;
  for (const kind of Object.keys(models) as PickupKind[]) containers[kind] = await LoadAssetContainerAsync(models[kind].url, scene, { pluginExtension: '.glb' });
  const pivots: Record<PickupKind, TransformNode[]> = { vest: [], mug: [], medkit: [], jug: [], sniper: [], bazooka: [] };
  const make = (kind: PickupKind, index: number) => {
    const instance = containers[kind].instantiateModelsToScene((name) => `${kind}-${index}-${name}`, false);
    for (const group of instance.animationGroups) group.stop();
    const pivot = new TransformNode(`pickup-${kind}-${index}`, scene);
    for (const node of instance.rootNodes) (node as TransformNode).parent = pivot;
    for (const node of pivot.getDescendants()) if (node.name.endsWith('-Rotura')) (node as TransformNode).setEnabled(false);
    for (const mesh of pivot.getChildMeshes()) mesh.isPickable = false;
    pivot.scaling.setAll(models[kind].scale); pivot.setEnabled(false); pivots[kind].push(pivot);
  };
  return {
    /** `spots` son los puntos del mapa; `available[i]` dice si el recogible i está en su lugar. */
    update(kind: PickupKind, spots: readonly Vec3[], available: readonly boolean[], now: number) {
      while (pivots[kind].length < spots.length) make(kind, pivots[kind].length);
      const turn = now / 1000 * Math.PI * 2 / pickupConfig.spinSecondsPerTurn;
      pivots[kind].forEach((pivot, i) => {
        const spot = spots[i], on = !!spot && available[i] === true;
        pivot.setEnabled(on);
        if (!on || !spot) return;
        pivot.position.set(spot.x, spot.y + pickupConfig.hoverHeight + Math.sin(now / 1000 * 2 + i) * 0.07, spot.z);
        pivot.rotation.y = turn + i;
      });
    },
    dispose() { for (const list of Object.values(pivots)) for (const pivot of list) pivot.dispose(); for (const c of Object.values(containers)) c.dispose(); }
  };
}
export type PickupEffects = Awaited<ReturnType<typeof createPickupEffects>>;
