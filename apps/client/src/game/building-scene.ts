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
import { RawCubeTexture } from '@babylonjs/core/Materials/Textures/rawCubeTexture';
import { Constants } from '@babylonjs/core/Engines/constants';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import { towerData, mapInteractionConfig } from '@office/game-config/maps';
import { fpsConfig, networkConfig } from '@office/game-config';
import type { MapState } from '@office/protocol';
import furnishedUrl from '../../../../assets/optimized/environments/office-tower/office-tower.glb?url';
import emptyUrl from '../../../../assets/optimized/environments/prop-hunt/office-tower-props.glb?url';
const soundFiles = import.meta.glob('../../../../assets/optimized/environments/office-tower/sonidos/*.wav', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
export async function createBuildingScene(engine: AbstractEngine, propHunt = false) {
  // Prop Hunt usa el mismo edificio sin muebles sueltos: los objetos se reparten en cada ronda.
  const modelUrl = propHunt ? emptyUrl : furnishedUrl;
  registerBuiltInLoaders();
  const scene = new Scene(engine); scene.clearColor = new Color4(0.12, 0.16, 0.2, 1);
  scene.imageProcessingConfiguration.toneMappingEnabled = true;
  scene.imageProcessingConfiguration.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
  const ambient = new HemisphericLight('building-fill', new Vector3(0, 1, 0), scene); ambient.intensity = 1.1; ambient.groundColor = new Color3(0.45, 0.48, 0.52);
  const sun = new DirectionalLight('building-sun', new Vector3(-0.4, -1, 0.5), scene); sun.position.set(20, 40, -15); sun.intensity = 1.2;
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
      return { open, close, active: close, lastChange: -1, wasOpen: false };
    });
    const shadows = new ShadowGenerator(fpsConfig.shadowMapSize, sun); shadows.bias = 0.001; shadows.normalBias = 0.04;
    const shadowMap = shadows.getShadowMap(); if (shadowMap) shadowMap.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONEVERYFRAME;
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
    let text = '', audioEnabled = false, liftMoving = false, audioCursor = 0, previousFloor = 0;
    const audioPool = Array.from({length:6},()=>new Audio());
    function sound(name: string, distance: number) {
      if (!audioEnabled || distance > 18) return;
      const url = Object.entries(soundFiles).find(([path])=>path.endsWith(`/${name}.wav`))?.[1]; if (!url) return;
      const audio = audioPool[audioCursor++%audioPool.length]!; audio.pause(); audio.src=url; audio.volume=Math.min(0.6,1/(1+distance*0.4));
      void audio.play().catch((error: unknown)=>console.warn('No se pudo reproducir el sonido del mapa.', error instanceof Error ? error.name : typeof error));
    }
    // Zumbido del motor: en bucle mientras el ascensor se mueve, entra cuando termina el arranque.
    const motor = new Audio(); motor.loop = true;
    const motorUrl = Object.entries(soundFiles).find(([path])=>path.endsWith('/ascensor_motor.wav'))?.[1]; if (motorUrl) motor.src = motorUrl;
    let motorTimer: ReturnType<typeof setTimeout> | undefined;
    const stopMotor = () => { clearTimeout(motorTimer); motor.pause(); motor.currentTime = 0; };
    let activeFloors: number[] = [];
    return { scene, shadows, enableAudio: () => { audioEnabled=true; },
      setShadows: (enabled: boolean) => { scene.shadowsEnabled=enabled; }, setDynamicShadows: (_enabled: boolean) => {},
      update: (y: number, state: MapState, tick: number, position: {x:number;z:number}) => {
        const floor = Math.max(0,Math.min(5,Math.floor((y+0.4)/mapInteractionConfig.floorHeight)));
        activeFloors=[]; floors.forEach((root,i)=>{ const enabled=Math.abs(i-floor)<=1; root.setEnabled(enabled); if(enabled)activeFloors.push(i+1); }); roof.setEnabled(floor>=4);
        for (const [i, d] of state.doors.entries()) {
          const clips=doorClips[i]!, clip=d.open?clips.open:clips.close;
          if(clips.lastChange!==d.changedTick || clips.wasOpen!==d.open) {
            if(clips.lastChange>=0) { const p=towerData.puertas[i]!.centro; sound(towerData.puertas[i]!.tipo==='corrediza'?'ascensor':d.open?'puerta_abrir':'puerta_cerrar',Math.hypot(position.x-p[0]!,position.z+p[2]!,y-p[1]!)); }
            clips.active.stop(); clip.start(false); clip.pause(); clips.active=clip; clips.lastChange=d.changedTick; clips.wasOpen=d.open;
          }
          const progress=d.changedTick===0?1:Math.max(0,Math.min(1,(tick-d.changedTick)/(networkConfig.simulationHz*mapInteractionConfig.doorSeconds)));
          clip.goToFrame(clip.from+(clip.to-clip.from)*progress);
        }
        cabin.position.y=state.lift.y;
        for(const suffix of ['A','B']) node(`Cabina_Puerta_${suffix}`).position.z=node(`Ascensor_P${state.lift.floor+1}_${suffix}`).position.z;
        const moving=state.lift.target!==null;
        const liftDistance=Math.hypot(position.x-12,y-state.lift.y,position.z);
        if(liftMoving&&!moving) { stopMotor(); sound('ascensor_llega',liftDistance); }
        if(!liftMoving&&moving) {
          sound('ascensor_viaje',liftDistance);
          if(audioEnabled&&motorUrl) { clearTimeout(motorTimer); motorTimer=setTimeout(()=>{ void motor.play().catch(()=>undefined); },1200); }
        }
        motor.volume=audioEnabled&&liftDistance<=18?Math.min(0.35,0.5/(1+liftDistance*0.4)):0;
        const label=`${moving?(state.lift.target!>previousFloor?'↑ ':'↓ '):''}${Math.round(state.lift.y/3.6)+1}`;
        if(label!==text) { texture.drawText(label,null,88,'bold 70px monospace','#ff8855','#10151b',true); text=label; }
        liftMoving=moving; previousFloor=state.lift.floor;
      },
      snapshot: () => ({ id:'office-tower', meshes:container.meshes.filter(m=>m.getTotalVertices()>0).length, triangles:container.meshes.reduce((n,m)=>n+m.getTotalIndices()/3,0), texturesReady:container.textures.every(t=>t.isReady()), activeFloors, animations:container.animationGroups.length }),
      dispose: () => { stopMotor(); motor.removeAttribute('src'); motor.load(); for(const audio of audioPool){audio.pause();audio.removeAttribute('src');audio.load();} }
    };
  } catch(error) {scene.dispose();throw error;}
}
