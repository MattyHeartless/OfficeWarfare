import { createBlast } from './blast';
import type { Scene } from '@babylonjs/core/scene';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { heliConfig } from '@office/game-config';
import { canBoard, heliMuzzle } from '@office/simulation';
import type { HeliState } from '@office/protocol';
import { getBindings, keyLabel } from './key-bindings';
import modelUrl from '../../../../assets/optimized/vehicles/mi24/mi24.glb?url';

type Vec3 = { x: number; y: number; z: number };
export interface HeliSounds {
  once(name: string, source: Vec3): void;
  loopStart(name: string): void;
  loopMove(name: string, source: Vec3): void;
  loopStop(name: string): void;
}

/** Dibuja el helicóptero con lo que manda el servidor: posición suavizada, rotores, balas, sonido y los controles en pantalla. */
export async function createHelicopterView(scene: Scene) {
  const container = await LoadAssetContainerAsync(modelUrl, scene, { pluginExtension: '.glb', pluginOptions: { gltf: { animationStartMode: 0 } } });
  container.addAllToScene();
  const holder = new TransformNode('heli', scene), anchor = new TransformNode('heli-coordinate-adapter', scene);
  anchor.parent = holder; anchor.rotation.y = Math.PI;
  for (const root of container.rootNodes) root.parent = anchor;
  for (const mesh of container.meshes) mesh.isPickable = false;
  const find = (name: string) => {
    const node = [...container.transformNodes, ...container.meshes].find(n => n.name === name) as TransformNode | undefined;
    if (node) { node.rotation = node.rotationQuaternion?.toEulerAngles() ?? node.rotation; node.rotationQuaternion = null; }
    return node;
  };
  const main = find('RotorPrincipal'), tail = find('RotorCola'), guns = [find('CanonIzq'), find('CanonDer')], flashes = [find('FogonazoIzq'), find('FogonazoDer')];
  for (const flash of flashes) flash?.setEnabled(false);
  const tracerMaterial = new StandardMaterial('heli-tracer', scene); tracerMaterial.emissiveColor = new Color3(1, 0.8, 0.3); tracerMaterial.disableLighting = true;
  const tracer = MeshBuilder.CreateBox('heli-tracer', { width: 0.07, height: 0.07, depth: 1 }, scene);
  tracer.material = tracerMaterial; tracer.isPickable = false; tracer.setEnabled(false);
  const blast = createBlast(scene);
  let seenWreck: number | null = null, seenHealth: number | null = null, hurt = 0, smokeClock = 0;
  // Humo del aparato dañado: unas cuantas bocanadas que se reciclan.
  const smokeMaterial = new StandardMaterial('heli-smoke', scene); smokeMaterial.diffuseColor = new Color3(0.1, 0.09, 0.09); smokeMaterial.specularColor = Color3.Black();
  const puffs = Array.from({ length: 14 }, () => {
    const mesh = MeshBuilder.CreateIcoSphere('heli-smoke', { radius: 1, subdivisions: 1 }, scene);
    mesh.material = smokeMaterial; mesh.isPickable = false; mesh.setEnabled(false);
    return { mesh, age: 9 };
  });
  const panel = document.createElement('div');
  panel.style.cssText = 'position:fixed;left:50%;top:9%;transform:translateX(-50%);z-index:20;pointer-events:none;background:rgba(20,24,28,.82);color:#fff;border-radius:12px;padding:10px 16px;font:600 15px/1.5 "OW Fira Sans",sans-serif;text-align:center;white-space:pre-line;display:none';
  document.body.append(panel);
  let text = '', shotTick = -1, shotAge = 1, spin = 0, gunSpin = 0, gunHeat = 0, placed = false, sound: string | null = null;
  const position = new Vector3(), shown = { x: 0, y: 0, z: 0, yaw: 0 };
  let yaw = 0, pitch = 0, roll = 0, last: HeliState | null = null, age = 0;
  const show = (next: string) => { if (next === text) return; text = next; panel.textContent = next; panel.style.display = next ? 'block' : 'none'; };
  return {
    /** `me` = tu id; `standing` = tu posición si puedes subirte. Devuelve dónde quedó dibujado. */
    update(state: HeliState, carrier: string | null | undefined, me: string, standing: Vec3 | null, dt: number, sounds: HeliSounds | null) {
      // Explosión: solo si lo vemos pasar (quien llega después no la oye).
      const wreck = state.wreck ?? 0;
      if (wreck && seenWreck === 0) {
        blast.start({ x: state.x, y: state.y, z: state.z });
        sounds?.once(`heli_explosion_${1 + Math.floor(Math.random() * 4)}`, { x: state.x, y: state.y + 2, z: state.z });
      }
      if (wreck !== seenWreck) { if (!wreck && seenWreck) { placed = false; shotTick = -1; } seenWreck = wreck; holder.setEnabled(!wreck); }
      blast.update(dt);
      const health = state.health ?? heliConfig.health, percent = Math.ceil(100 * health / heliConfig.health);
      if (seenHealth !== null && health < seenHealth) hurt = 3;
      seenHealth = health; hurt = Math.max(0, hurt - dt);
      // Echa humo a media vida, y mucho más cuando ya casi cae.
      smokeClock += dt;
      if (!wreck && percent <= 50 && smokeClock > (percent <= 20 ? 0.08 : 0.3)) {
        const puff = puffs.find(p => p.age >= 1.6);
        if (puff) { smokeClock = 0; puff.age = 0; puff.mesh.position.set(position.x + Math.random() - 0.5, position.y + 3.2, position.z + Math.random() - 0.5); }
      }
      for (const puff of puffs) {
        puff.age += dt;
        puff.mesh.setEnabled(puff.age < 1.6);
        if (puff.age >= 1.6) continue;
        puff.mesh.position.y += dt * 2.2; puff.mesh.scaling.setAll(0.25 + puff.age * 0.7); puff.mesh.visibility = 0.7 * (1 - puff.age / 1.6);
      }
      if (state !== last && (!last || state.x !== last.x || state.y !== last.y || state.z !== last.z || state.vx !== last.vx || state.vz !== last.vz)) age = 0;
      last = state; age = Math.min(0.15, age + dt);
      // Entre un aviso del servidor y el siguiente sigue avanzando a su velocidad; lo que falte se corrige suave.
      const target = new Vector3(state.x + state.vx * age, state.y + state.vy * age, state.z + state.vz * age);
      const k = Math.min(1, dt * 14);
      if (!placed || Vector3.Distance(position, target) > 8) { position.copyFrom(target); yaw = state.yaw; placed = true; }
      else { Vector3.LerpToRef(position, target, k, position); yaw += Math.atan2(Math.sin(state.yaw - yaw), Math.cos(state.yaw - yaw)) * k; }
      pitch += (state.pitch - pitch) * k; roll += (state.roll - roll) * k;
      holder.position.copyFrom(position);
      holder.rotation.set(pitch, yaw, roll);
      spin += dt * state.rotor * state.rotor * 42;
      if (main) main.rotation.y = spin;
      if (tail) tail.rotation.x = spin * 1.7;
      // Balas: un trazo corto y el fogonazo del cañón que disparó.
      const shot = state.shot;
      shotAge += dt; gunHeat = Math.max(0, gunHeat - dt * 1.5);
      if (shot && shot.tick !== shotTick) {
        if (shotTick >= 0 || state.pilot) { shotAge = 0; gunHeat = 1; }
        shotTick = shot.tick;
      }
      // El trazo sale del cañón que se ve (no de donde lo tenía el servidor un instante antes) y va recto al punto de impacto.
      if (shot && shotAge < 0.07) {
        const muzzle = heliMuzzle({ x: position.x, y: position.y, z: position.z, yaw, pitch, roll }, shot.left ? 1 : -1);
        const from = new Vector3(muzzle.x, muzzle.y, muzzle.z), to = new Vector3(shot.to.x, shot.to.y, shot.to.z), length = Math.min(9, Vector3.Distance(from, to));
        const direction = to.subtract(from).normalize();
        tracer.position.copyFrom(from.add(direction.scale(length / 2 + 0.5))); tracer.scaling.z = Math.max(0.1, length); tracer.lookAt(to);
      }
      const firing = shotAge < 0.07;
      tracer.setEnabled(firing);
      flashes[0]?.setEnabled(firing && !!shot?.left); flashes[1]?.setEnabled(firing && !shot?.left);
      gunSpin += dt * gunHeat * 30;
      for (const gun of guns) if (gun) gun.rotation.z = gunSpin;
      // Sonido del rotor: arrancando, en marcha o apagándose.
      const next = state.rotor <= 0 || wreck ? null : !state.pilot ? 'heli_apagado' : state.rotor < 1 ? 'heli_arranque_rotor' : 'heli_vuelo';
      if (sounds) {
        const at = { x: position.x, y: position.y + 2, z: position.z };
        if (next !== sound) { if (sound) sounds.loopStop(sound); if (next) sounds.loopStart(next); sound = next; }
        if (sound) sounds.loopMove(sound, at);
        if (gunHeat > 0.75) { sounds.loopStart('heli_canon'); sounds.loopMove('heli_canon', at); } else sounds.loopStop('heli_canon');
      }
      const keys = getBindings(), key = (id: keyof typeof keys) => keyLabel(keys[id]);
      if (state.pilot === me) {
        const status = state.rotor < 1 ? `Encendiendo rotor ${Math.round(state.rotor * 100)} %` : state.landed ? `Posado · ${key('forward')} o ${key('jump')} para despegar` : `En vuelo · altura ${Math.round(state.y)} m`;
        show(`MI-24 · blindaje ${percent} % · ${health ? status : '¡Derribado! Salta'}\n${key('forward')}/${key('jump')}: subir · ${key('back')}/${key('crouch')}: bajar · ${key('left')}/${key('right')}: ladearte\nRatón: girar y apuntar · mirar abajo avanza, mirar arriba frena y retrocede\nClic derecho: apuntar sin mover el helicóptero\nClic: metralletas · ${key('interact')}: ${state.landed ? 'bajarte' : 'saltar (la caída duele)'}`);
      } else if (wreck) show('');
      else {
        const near = !!standing && canBoard(state, standing), locked = carrier !== undefined && carrier !== me;
        show([hurt > 0 ? `MI-24 · blindaje ${percent} %` : '', carrier === me ? '🔑 Llevas la llave del helicóptero' : '',
          !near ? '' : locked ? 'Necesitas la llave para encender el helicóptero' : `Presiona ${key('interact')} para subir al helicóptero`].filter(Boolean).join('\n'));
      }
      shown.x = position.x; shown.y = position.y; shown.z = position.z; shown.yaw = yaw;
      return shown;
    },
    hide() { show(''); },
    dispose() { blast.dispose(); for (const puff of puffs) puff.mesh.dispose(); smokeMaterial.dispose(); panel.remove(); container.dispose(); holder.dispose(); tracer.dispose(); }
  };
}
