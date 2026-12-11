import { Scene } from '@babylonjs/core/scene';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { registerBuiltInLoaders } from '@babylonjs/loaders/dynamic';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture';
import { RawCubeTexture } from '@babylonjs/core/Materials/Textures/rawCubeTexture';
import { Constants } from '@babylonjs/core/Engines/constants';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { createOutdoors } from './outdoors';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import { towerData, mapInteractionConfig, sourcePoint } from '@office/game-config/maps';
import { doorPlane } from '@office/game-config/door-swing';
import { fpsConfig, networkConfig } from '@office/game-config';
import type { MapState } from '@office/protocol';
import furnishedUrl from '../../../../assets/optimized/environments/office-tower/office-tower.glb?url';
import emptyUrl from '../../../../assets/optimized/environments/prop-hunt/office-tower-props.glb?url';
/** Salida de sonido del edificio: la sesión decide volumen, paneo y muros según dónde está quien escucha. */
type Point = { x: number; y: number; z: number };
export interface BuildingAudioSink { play(name: string, source: Point): void; playNearest(name: string, sources: Point[]): void; motor: { start(): void; move(source: Point): void; stop(): void } }
export async function createBuildingScene(engine: AbstractEngine, propHunt = false) {
  // Prop Hunt usa el mismo edificio sin muebles sueltos: los objetos se reparten en cada ronda.
  const modelUrl = propHunt ? emptyUrl : furnishedUrl;
  registerBuiltInLoaders();
  const scene = new Scene(engine);
  scene.imageProcessingConfiguration.toneMappingEnabled = true;
  scene.imageProcessingConfiguration.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
  // Luz de un día soleado: el cielo azul rellena y el sol, bajo y cálido, da el brillo principal.
  const ambient = new HemisphericLight('building-fill', new Vector3(0, 1, 0), scene); ambient.intensity = 0.95; ambient.diffuse = new Color3(0.82, 0.9, 1); ambient.groundColor = new Color3(0.5, 0.47, 0.42);
  const sun = new DirectionalLight('building-sun', new Vector3(-0.55, -0.72, 0.42), scene); sun.position.set(30, 40, -25); sun.intensity = 1.9; sun.diffuse = new Color3(1, 0.93, 0.8);
  const outdoors = createOutdoors(scene, sun.direction);
  const faces = [[190,205,220], [145,163,181], [240,235,218], [100,110,120], [190,200,210], [170,185,195]].map(color => {
    const data = new Uint8Array(16*16*4); for (let i=0; i<256; i++) data.set([...color, 255], i*4); return data;
  });
  const env = new RawCubeTexture(scene, faces, 16, Constants.TEXTUREFORMAT_RGBA, Constants.TEXTURETYPE_UNSIGNED_BYTE, true, false);
  env.gammaSpace = false; scene.environmentTexture = env; scene.environmentIntensity = 0.9;
  try {
    const container = await LoadAssetContainerAsync(modelUrl, scene, { pluginExtension: '.glb', pluginOptions: { gltf: { animationStartMode: 0 } } });
    container.addAllToScene();
    const anchor = new TransformNode('building-coordinate-adapter', scene); anchor.rotation.y = Math.PI;
    for (const root of container.rootNodes) root.parent = anchor;
    const nodes = [...container.meshes, ...container.transformNodes];
    const node = (name: string) => { const found = nodes.find(n => n.name === name); if (!found) throw new Error(`Falta ${name} en el edificio.`); return found; };
    const floors = towerData.pisos.map(floor => node(floor.nodo)), cabin = node('Cabina'), roof = node('Azotea');
    const groups = new Map(container.animationGroups.map(g => [g.name, g]));
    const doorClips = towerData.puertas.map(door => {
      const open = groups.get(`${door.nombre}_Abrir`), close = groups.get(`${door.nombre}_Cerrar`);
      if (!open || !close) throw new Error(`Faltan clips de ${door.nombre}.`);
      // La hoja se envuelve en un nodo "espejo": si quien abrió estaba del otro lado, se refleja la animación en el plano de la puerta
      // y la puerta gira alejándose de él, sin necesitar otra animación.
      const plane = doorPlane(door), mirrors: { node: TransformNode; local: 'x' | 'z'; center: number }[] = [];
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
    const shadows = new ShadowGenerator(fpsConfig.shadowMapSize, sun); shadows.bias = 0.001; shadows.normalBias = 0.04;
    const shadowMap = shadows.getShadowMap(); if (shadowMap) shadowMap.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONEVERYFRAME;
    // El edificio proyecta sombra: el sol solo entra por las ventanas y deja manchas de luz en el piso. Fachada, losas, muros de concreto y azotea.
    shadows.usePercentageCloserFiltering = true; shadows.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
    const roofRoot = nodes.find(n => n.name === 'Azotea');
    for (const mesh of container.meshes) if (/^P\d_(fachada|losa|concreto)$/.test(mesh.name) || (roofRoot && mesh.isDescendantOf(roofRoot) && mesh.getTotalVertices() > 0)) shadows.addShadowCaster(mesh, false);
    // La luz ambiental sostiene interiores. Solo cuerpos remotos proyectan sombras dinamicas.
    for (const mesh of container.meshes) { mesh.receiveShadows = true; mesh.isPickable = false; }
    const texture = new DynamicTexture('lift-floor-display', {width:256,height:128}, scene, false);
    const displayMaterial = new StandardMaterial('lift-floor-display', scene); displayMaterial.diffuseTexture = texture; displayMaterial.emissiveColor = Color3.White(); displayMaterial.backFaceCulling = false;
    for (const [index, pos] of towerData.ascensor.indicadores.entries()) {
      const screen = MeshBuilder.CreatePlane('lift-display', {width:0.48,height:0.2}, scene); screen.parent = floors[index]!;
      screen.position.set(pos[0]!+0.004, pos[1]!, pos[2]!); screen.rotation.y = -Math.PI/2; screen.material = displayMaterial;
    }
    const cabinDisplay = MeshBuilder.CreatePlane('lift-cabin-display', {width:0.48,height:0.2}, scene);
    cabinDisplay.parent=cabin; const displayPos=towerData.ascensor.indicadorCabina;
    cabinDisplay.position.set(displayPos[0]!+0.004,displayPos[1]!,displayPos[2]!); cabinDisplay.rotation.y=Math.PI/2; cabinDisplay.material=displayMaterial;
    // Luz de cada botón: se enciende al elegir un piso y se apaga al llegar. Botones de la cabina (suben con ella) y de llamar (fijos en cada piso).
    const lampMaterial = new StandardMaterial('lift-button-lamp', scene);
    lampMaterial.emissiveColor = new Color3(1, 0.55, 0.12); lampMaterial.disableLighting = true; lampMaterial.alpha = 0.6; lampMaterial.backFaceCulling = false; lampMaterial.zOffset = -3;
    const lamps = towerData.ascensor.botones.map((b) => {
      const mesh = MeshBuilder.CreatePlane('lift-button-lamp', { width: 0.3, height: 0.17 }, scene);
      const p = sourcePoint(b.pos); mesh.rotation.y = Math.PI / 2; mesh.material = lampMaterial; mesh.isPickable = false; mesh.setEnabled(false);
      return { mesh, piso: b.piso, cabin: b.tipo === 'cabina', x: p.x + b.normal[0]! * 0.015, y: p.y, z: p.z };
    });
    let pendingKey = '', pendingFloors = new Set<number>();
    let text = '', liftMoving = false, previousFloor = 0, sink: BuildingAudioSink | null = null;
    // El motor entra cuando termina el arranque y se corta al llegar.
    let motorTimer: ReturnType<typeof setTimeout> | undefined;
    const stopMotor = () => { clearTimeout(motorTimer); sink?.motor.stop(); };
    let activeFloors: number[] = [];
    return { scene, shadows, enableAudio: () => {}, setAudioSink: (next: BuildingAudioSink | null) => { sink = next; },
      setShadows: (enabled: boolean) => { scene.shadowsEnabled=enabled; sun.intensity = enabled ? 1.9 : 1.15; }, setDynamicShadows: (_enabled: boolean) => {},
      update: (y: number, state: MapState, tick: number, liftY: number) => {
        const floor = Math.max(0,Math.min(5,Math.floor((y+0.4)/mapInteractionConfig.floorHeight)));
        activeFloors=[]; floors.forEach((root,i)=>{ const enabled=Math.abs(i-floor)<=1; root.setEnabled(enabled); if(enabled)activeFloors.push(i+1); }); roof.setEnabled(floor>=4);
        for (const [i, d] of state.doors.entries()) {
          const clips=doorClips[i]!, clip=d.open?clips.open:clips.close, side=d.side??1;
          if(clips.side!==side) { clips.side=side; for(const m of clips.mirrors) { m.node.scaling.set(1,1,1); m.node.position.set(0,0,0); if(side===-1) { m.node.scaling[m.local]=-1; m.node.position[m.local]=2*m.center; } } }
          if(clips.lastChange!==d.changedTick || clips.wasOpen!==d.open) {
            if(clips.lastChange>=0) { const p=towerData.puertas[i]!.centro; sink?.play(towerData.puertas[i]!.tipo==='corrediza'?'ascensor':d.open?'puerta_abrir':'puerta_cerrar',{ x:p[0]!, y:p[1]!, z:-p[2]! }); }
            clips.active.stop(); clip.start(false); clip.pause(); clips.active=clip; clips.lastChange=d.changedTick; clips.wasOpen=d.open;
          }
          const progress=d.changedTick===0?1:Math.max(0,Math.min(1,(tick-d.changedTick)/(networkConfig.simulationHz*mapInteractionConfig.doorSeconds)));
          clip.goToFrame(clip.from+(clip.to-clip.from)*progress);
        }
        cabin.position.y=liftY;
        // Pisos elegidos: los que esperan en la cola y el destino al que va la cabina.
        const pending = new Set<number>([...state.lift.queue, ...(state.lift.target !== null ? [state.lift.target] : [])]);
        const key = [...pending].sort().join(',');
        if (key !== pendingKey) {
          // Piso nuevo en la lista = alguien pulsó un botón: suena el botón más cercano a quien escucha.
          for (const f of pending) if (!pendingFloors.has(f)) {
            const sources = lamps.filter(l => l.piso === f).map(l => ({ x: l.x, y: l.y + (l.cabin ? liftY : 0), z: l.z }));
            sink?.playNearest('boton', sources);
          }
          pendingKey = key; pendingFloors = pending;
        }
        for (const l of lamps) { l.mesh.setEnabled(pending.has(l.piso)); if (l.cabin) l.mesh.position.set(l.x, l.y + liftY, l.z); else l.mesh.position.set(l.x, l.y, l.z); }
        for(const suffix of ['A','B']) node(`Cabina_Puerta_${suffix}`).position.z=node(`Ascensor_P${state.lift.floor+1}_${suffix}`).position.z;
        const moving=state.lift.target!==null;
        const liftSource = { x: 12, y: liftY + 1, z: 0 };
        if(liftMoving&&!moving) { stopMotor(); sink?.play('ascensor_llega',liftSource); }
        if(!liftMoving&&moving) { sink?.play('ascensor_viaje',liftSource); clearTimeout(motorTimer); motorTimer=setTimeout(()=>sink?.motor.start(),1200); }
        if(moving) sink?.motor.move(liftSource);
        const label=`${moving?(state.lift.target!>previousFloor?'↑ ':'↓ '):''}${Math.round(state.lift.y/3.6)+1}`;
        if(label!==text) { texture.drawText(label,null,88,"bold 70px 'OW Fira Sans', sans-serif",'#ff8855','#10151b',true); text=label; }
        liftMoving=moving; previousFloor=state.lift.floor;
      },
      snapshot: () => ({ id:'office-tower', meshes:container.meshes.filter(m=>m.getTotalVertices()>0).length, triangles:container.meshes.reduce((n,m)=>n+m.getTotalIndices()/3,0), texturesReady:container.textures.every(t=>t.isReady()), activeFloors, animations:container.animationGroups.length }),
      dispose: () => { stopMotor(); outdoors.dispose(); }
    };
  } catch(error) {scene.dispose();throw error;}
}
