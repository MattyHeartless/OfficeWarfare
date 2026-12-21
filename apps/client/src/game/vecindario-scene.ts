import { Scene } from '@babylonjs/core/scene';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { registerBuiltInLoaders } from '@babylonjs/loaders/dynamic';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import '@babylonjs/core/Meshes/instancedMesh';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import '@babylonjs/core/Engines/Extensions/engine.dynamicTexture';
import { mapInteractionConfig, mapLift, mapPanes, sourcePoint } from '@office/game-config/maps';
import { vecindarioData } from '@office/game-config/vecindario-data';
import { doorPlane } from '@office/game-config/door-swing';
import { fpsConfig, networkConfig } from '@office/game-config';
import type { MapState } from '@office/protocol';
import type { BuildingAudioSink } from './building-scene';
import mapUrl from '../../../../assets/optimized/environments/vecindario/vecindario.glb?url';
import skyUrl from '../../../../assets/optimized/environments/vecindario/cielo.glb?url';

const horizon = new Color3(0.78, 0.88, 0.97);
/**
 * Vecindario a cielo abierto: calles, casas con puertas que abren y un edificio de siete pisos. Devuelve lo mismo que las demás escenas.
 * El elevador lleva por las ocho paradas, los cristales se rompen y las farolas y lámparas alumbran lo que tienen cerca.
 */
export async function createVecindarioScene(engine: AbstractEngine) {
  registerBuiltInLoaders();
  const scene = new Scene(engine);
  scene.imageProcessingConfiguration.toneMappingEnabled = true;
  scene.imageProcessingConfiguration.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
  scene.clearColor = new Color4(horizon.r, horizon.g, horizon.b, 1);
  scene.fogMode = Scene.FOGMODE_EXP2; scene.fogColor = horizon.clone(); scene.fogDensity = 0.0016;
  const ambient = new HemisphericLight('vecindario-fill', new Vector3(0, 1, 0), scene); ambient.intensity = 1; ambient.diffuse = new Color3(0.86, 0.92, 1); ambient.groundColor = new Color3(0.58, 0.55, 0.48);
  const sun = new DirectionalLight('vecindario-sun', new Vector3(-0.45, -0.8, 0.4), scene); sun.position.set(40, 70, -35); sun.intensity = 1.7; sun.diffuse = new Color3(1, 0.94, 0.82);
  try {
    const [container, sky] = await Promise.all([
      LoadAssetContainerAsync(mapUrl, scene, { pluginExtension: '.glb', pluginOptions: { gltf: { animationStartMode: 0 } } }),
      LoadAssetContainerAsync(skyUrl, scene, { pluginExtension: '.glb' })]);
    container.addAllToScene(); sky.addAllToScene();
    const anchor = new TransformNode('vecindario-coordinate-adapter', scene); anchor.rotation.y = Math.PI;
    for (const root of [...container.rootNodes, ...sky.rootNodes]) root.parent = anchor;
    // El cielo, las nubes y la ciudad lejana no se iluminan ni dan sombra: se ven tal cual y sin neblina.
    for (const mesh of sky.meshes) { mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true; mesh.infiniteDistance = false; if (mesh.material) { mesh.material.fogEnabled = false; } }
    const groups = new Map(container.animationGroups.map(g => [g.name, g]));
    // Puertas de las casas, del edificio y del elevador (corredizas).
    const doorClips = vecindarioData.puertas.map(door => {
      const open = groups.get(`${door.nombre}_Abrir`), close = groups.get(`${door.nombre}_Cerrar`);
      if (!open || !close) return null;
      const plane = door.tipo === 'corrediza' ? null : doorPlane(door), mirrors: { node: TransformNode; local: 'x' | 'z'; center: number }[] = [];
      if (plane) {
        const leaves = [...new Set(open.targetedAnimations.map(t => t.target as TransformNode))];
        for (const leaf of leaves.filter(l => !leaves.some(o => o !== l && l.isDescendantOf(o)))) {
          const parent = leaf.parent as TransformNode | null; if (!parent) continue;
          parent.computeWorldMatrix(true);
          const inverse = parent.getWorldMatrix().clone().invert();
          const normal = Vector3.TransformNormal(plane.axis === 'x' ? Vector3.Right() : Vector3.Forward(), inverse).normalize();
          const local = Math.abs(normal.x) > 0.9 ? 'x' : Math.abs(normal.z) > 0.9 ? 'z' : null; if (!local) continue;
          const origin = Vector3.TransformCoordinates(plane.axis === 'x' ? new Vector3(plane.plane, 0, 0) : new Vector3(0, 0, plane.plane), inverse);
          const node = new TransformNode(`door-mirror-${door.nombre}`, scene); node.parent = parent; leaf.parent = node;
          mirrors.push({ node, local, center: origin[local] });
        }
      }
      return { open, close, active: close, lastChange: -1, wasOpen: false, mirrors, side: 1 as 1 | -1 };
    });
    const shadows = new ShadowGenerator(fpsConfig.shadowMapSize, sun); shadows.bias = 0.002; shadows.normalBias = 0.04;
    shadows.usePercentageCloserFiltering = true; shadows.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
    // Lo fijo del mapa proyecta sombra una sola vez; las puertas se mueven pero son pequeñas y no la proyectan.
    const shadowMap = shadows.getShadowMap(); if (shadowMap) shadowMap.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
    const doorMeshes = new Set(doorClips.flatMap(c => c ? c.open.targetedAnimations.flatMap(t => [t.target as TransformNode, ...(t.target as TransformNode).getChildMeshes(false)]) : []));
    for (const mesh of container.meshes) {
      mesh.isPickable = false;
      if (!mesh.getTotalVertices()) continue;
      mesh.receiveShadows = true;
      if (!doorMeshes.has(mesh as never) && !/^Cristal_|^Cabina/.test(mesh.name)) shadows.addShadowCaster(mesh, false);
    }
    // ---- elevador: cabina, sus puertas, indicadores de piso y luces de los botones
    const node = (name: string) => { const found = [...container.transformNodes, ...container.meshes].find(n => n.name === name); if (!found) throw new Error(`Falta ${name} en el mapa.`); return found as TransformNode; };
    const lift = mapLift('vecindario')!, base = lift.levels[0]!, cabin = node('Cabina'), cabinDoors = [node('Cabina_Puerta_A'), node('Cabina_Puerta_B')];
    const data = vecindarioData.ascensor as unknown as { indicadorCabina: number[]; indicadores: number[][] };
    const texture = new DynamicTexture('lift-floor-display', { width: 256, height: 128 }, scene, false);
    const displayMaterial = new StandardMaterial('lift-floor-display', scene); displayMaterial.diffuseTexture = texture; displayMaterial.emissiveColor = Color3.White(); displayMaterial.backFaceCulling = false;
    const display = (pos: readonly number[], rotation: number, parent: TransformNode) => {
      const screen = MeshBuilder.CreatePlane('lift-display', { width: 0.48, height: 0.2 }, scene); screen.parent = parent;
      screen.position.set(pos[0]! + 0.004, pos[1]!, pos[2]!); screen.rotation.y = rotation; screen.material = displayMaterial; screen.isPickable = false;
    };
    for (const pos of data.indicadores) display(pos, -Math.PI / 2, anchor);
    display(data.indicadorCabina, Math.PI / 2, cabin);
    const lampMaterial = new StandardMaterial('lift-button-lamp', scene);
    lampMaterial.emissiveColor = new Color3(1, 0.55, 0.12); lampMaterial.disableLighting = true; lampMaterial.alpha = 0.6; lampMaterial.backFaceCulling = false; lampMaterial.zOffset = -3;
    const lamps = lift.botones.map((b) => {
      const mesh = MeshBuilder.CreatePlane('lift-button-lamp', { width: 0.19, height: 0.14 }, scene);
      const p = sourcePoint(b.pos); mesh.rotation.y = Math.PI / 2; mesh.material = lampMaterial; mesh.isPickable = false; mesh.setEnabled(false);
      return { mesh, piso: b.piso, cabin: b.tipo === 'cabina', x: p.x + b.normal[0]! * 0.015, y: p.y, z: p.z };
    });
    // ---- cristales rompibles
    const panes = mapPanes('vecindario').map(p => ({ node: node(`Cristal_${p.id}`), center: { x: (p.box.min.x + p.box.max.x) / 2, y: (p.box.min.y + p.box.max.y) / 2, z: (p.box.min.z + p.box.max.z) / 2 } }));
    const broken = new Set<number>();
    // ---- luces: solo existen unas cuantas y se mudan a las lámparas más cercanas a quien juega
    const sources = vecindarioData.luces.map(l => ({ point: sourcePoint(l.pos), street: l.tipo === 'calle' }));
    const bulbs = Array.from({ length: 6 }, (_, i) => { const light = new PointLight(`vecindario-bulb-${i}`, Vector3.Zero(), scene); light.intensity = 0; return light; });
    for (const material of container.materials) {
      (material as { maxSimultaneousLights?: number }).maxSimultaneousLights = bulbs.length + 2;
      const glow = material.name === 'luz_calle' ? new Color3(1, 0.78, 0.4) : material.name === 'luz_int' ? new Color3(1, 0.92, 0.75) : null;
      if (glow) (material as { emissiveColor?: Color3 }).emissiveColor = glow;
    }
    let lightSpot = '';
    const placeLights = () => {
      const eye = scene.activeCamera?.globalPosition; if (!eye) return;
      const spot = `${Math.round(eye.x)},${Math.round(eye.y)},${Math.round(eye.z)}`; if (spot === lightSpot) return; lightSpot = spot;
      // La altura pesa más: que no alumbre la lámpara del piso de arriba.
      const near = sources.map(s => ({ s, d: (s.point.x - eye.x) ** 2 + (s.point.z - eye.z) ** 2 + ((s.point.y - eye.y) * 3) ** 2 })).sort((a, b) => a.d - b.d).slice(0, bulbs.length);
      for (const [i, bulb] of bulbs.entries()) {
        const source = near[i]?.s; if (!source) { bulb.intensity = 0; continue; }
        bulb.position.set(source.point.x, source.point.y - 0.15, source.point.z);
        bulb.diffuse = source.street ? new Color3(1, 0.75, 0.38) : new Color3(1, 0.9, 0.7);
        bulb.range = source.street ? 14 : 7; bulb.intensity = source.street ? 1.6 : 0.7;
      }
    };
    const [ix0, iz0, ix1, iz1] = lift.interior as [number, number, number, number], cabinSound = { x: (ix0 + ix1) / 2, z: -(iz0 + iz1) / 2 };
    let sink: BuildingAudioSink | null = null;
    let pendingKey = '', pendingFloors = new Set<number>(), text = '', liftMoving = false;
    let motorTimer: ReturnType<typeof setTimeout> | undefined;
    const stopMotor = () => { clearTimeout(motorTimer); sink?.motor.stop(); };
    return { scene, shadows, enableAudio: () => {}, setAudioSink: (next: BuildingAudioSink | null) => { sink = next; },
      setShadows: (enabled: boolean) => { scene.shadowsEnabled = enabled; sun.intensity = enabled ? 1.7 : 1.2; }, setDynamicShadows: (_enabled: boolean) => {},
      update: (_y: number, state: MapState, tick: number, liftY: number) => {
        placeLights();
        // Cristales: se esconden al romperse (y vuelven al empezar otra partida).
        for (const [i, pane] of panes.entries()) {
          const gone = state.broken.includes(i);
          if (gone === broken.has(i)) continue;
          pane.node.setEnabled(!gone);
          if (gone) { broken.add(i); sink?.play('cristal_roto', pane.center); } else broken.delete(i);
        }
        cabin.position.y = liftY - base;
        const pending = new Set<number>([...state.lift.queue, ...(state.lift.target !== null ? [state.lift.target] : [])]);
        const key = [...pending].sort().join(',');
        if (key !== pendingKey) {
          for (const f of pending) if (!pendingFloors.has(f)) sink?.playNearest('boton', lamps.filter(l => l.piso === f).map(l => ({ x: l.x, y: l.y + (l.cabin ? liftY - base : 0), z: l.z })));
          pendingKey = key; pendingFloors = pending;
        }
        for (const l of lamps) { l.mesh.setEnabled(pending.has(l.piso)); l.mesh.position.set(l.x, l.y + (l.cabin ? liftY - base : 0), l.z); }
        for (const [i, d] of state.doors.entries()) {
          const clips = doorClips[i]; if (!clips) continue;
          const clip = d.open ? clips.open : clips.close, side = d.side ?? 1;
          if (clips.side !== side) { clips.side = side; for (const m of clips.mirrors) { m.node.scaling.set(1, 1, 1); m.node.position.set(0, 0, 0); if (side === -1) { m.node.scaling[m.local] = -1; m.node.position[m.local] = 2 * m.center; } } }
          if (clips.lastChange !== d.changedTick || clips.wasOpen !== d.open) {
            if (clips.lastChange >= 0) { const p = vecindarioData.puertas[i]!.centro; sink?.play(vecindarioData.puertas[i]!.tipo === 'corrediza' ? 'ascensor' : d.open ? 'puerta_abrir' : 'puerta_cerrar', { x: p[0]!, y: p[1]!, z: -p[2]! }); }
            clips.active.stop(); clip.start(false); clip.pause(); clips.active = clip; clips.lastChange = d.changedTick; clips.wasOpen = d.open;
          }
          const progress = d.changedTick === 0 ? 1 : Math.max(0, Math.min(1, (tick - d.changedTick) / (networkConfig.simulationHz * mapInteractionConfig.doorSeconds)));
          clip.goToFrame(clip.from + (clip.to - clip.from) * progress);
        }
        // Las hojas de la cabina copian a las del piso donde está.
        for (const [i, suffix] of ['A', 'B'].entries()) {
          const leaf = node(`Ascensor_P${state.lift.floor + 1}_${suffix}`);
          cabinDoors[i]!.position.z = leaf.position.z;
        }
        const moving = state.lift.target !== null, center = { x: cabinSound.x, y: liftY + 1, z: cabinSound.z };
        if (liftMoving && !moving) { stopMotor(); sink?.play('ascensor_llega', center); }
        if (!liftMoving && moving) { sink?.play('ascensor_viaje', center); clearTimeout(motorTimer); motorTimer = setTimeout(() => sink?.motor.start(), 1200); }
        if (moving) sink?.motor.move(center);
        const label = `${moving ? (state.lift.toY > state.lift.fromY ? '↑ ' : '↓ ') : ''}${(() => { const n = lift.levels.reduce((best, y, i) => Math.abs(y - state.lift.y) < Math.abs(lift.levels[best]! - state.lift.y) ? i : best, 0); return n === 0 ? 'PB' : n === lift.levels.length - 1 ? 'A' : n; })()}`;
        if (label !== text) { texture.drawText(label, null, 88, "bold 70px 'OW Fira Sans', sans-serif", '#ff8855', '#10151b', true); text = label; }
        liftMoving = moving;
      },
      snapshot: () => ({ id: 'vecindario', meshes: container.meshes.filter(m => m.getTotalVertices() > 0).length, triangles: container.meshes.reduce((n, m) => n + m.getTotalIndices() / 3, 0), texturesReady: container.textures.every(t => t.isReady()) }),
      dispose: () => { stopMotor(); } };
  } catch (error) { scene.dispose(); throw error; }
}
