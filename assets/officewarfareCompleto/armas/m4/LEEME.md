# OW-M4 · rifle para Office Warfare (three.js)

## Archivos
- `OWM4.glb`: modelo, texturas (WebP) y animaciones, todo incluido.
- `visor.html`: para probar las animaciones.
- `vista_previa.png`

Para abrir el visor hay que servir la carpeta (con doble clic no carga el GLB):

    python3 -m http.server 8000

y entrar a http://localhost:8000/visor.html (necesita internet: three.js viene de un CDN).

## Datos
- Escala real en metros (unos 84 cm de largo).
- El cañón apunta a -Z; arriba es +Y. El origen está donde asienta la mano derecha.
- Piezas móviles: `BoltCarrier`, `ChargingHandle`, `Magazine`, `MagRelease`, `Trigger`, `BoltCatch`.
- Piezas fijas: `Receiver`, `Stock`, `PistolGrip`, `Handguard`, `Barrel`, `DustCover`, `Selector`.
- Accesorios que se pueden ocultar (`.visible = false`): `Optic` (con su cristal y punto) y `Foregrip` (con bípode).
- Puntos: `Muzzle` (fogonazo), `EjectPort` (casquillos), `AimPoint` (ojo al apuntar).

## Animaciones
| Clip | Duración | Cuándo usarlo |
|---|---|---|
| `Fire` | 0.10 s | cada disparo (en ráfaga o automático, reiniciarlo en cada bala) |
| `FireLast` | 0.13 s | última bala: el cerrojo queda atrás (usar `clampWhenFinished`) |
| `Reload` | 2.2 s | recarga con bala en recámara |
| `ReloadEmpty` | 2.5 s | recarga tras `FireLast` |
| `Charge` | 0.9 s | tirar de la manija de carga (al sacar el arma, por ejemplo) |

No incluye manos, sonido, fogonazo, casquillos ni retroceso de cámara: eso va en el juego.

## Ejemplo
```js
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const gltf = await new GLTFLoader().loadAsync("OWM4.glb");
const gun = gltf.scene;
camera.add(gun);
scene.add(camera);
const hip = new THREE.Vector3(0.14, -0.17, -0.35);   // ajustar a ojo
gun.position.copy(hip);

const mixer = new THREE.AnimationMixer(gun);
const actions = {};
for (const clip of gltf.animations) {
  const a = mixer.clipAction(clip);
  a.setLoop(THREE.LoopOnce);
  a.clampWhenFinished = clip.name === "FireLast";
  actions[clip.name] = a;
}
function play(name) {
  mixer.stopAllAction();
  actions[name].reset().play();
}
// en el bucle: mixer.update(delta)

// Apuntar por la mira: llevar AimPoint al centro de la cámara
const aim = gun.getObjectByName("AimPoint");
gun.updateMatrixWorld(true);
const offset = gun.worldToLocal(aim.getWorldPosition(new THREE.Vector3()));
const ads = new THREE.Vector3(-offset.x, -offset.y, -0.12 - offset.z);
// gun.position.lerp(apuntando ? ads : hip, 0.2);
```

El material es metálico: la escena necesita un `environment`
(por ejemplo `RoomEnvironment` con `PMREMGenerator`, como en `visor.html`).

## Sonido del disparo
En `sonidos/`: `m4_disparo_1.wav`, `_2` y `_3` (variantes, mono 44.1 kHz).
`m4_rafaga_muestra.wav` es solo para escuchar cómo suenan seguidas.

Usar Web Audio, que permite que los disparos se superpongan en ráfaga:

```js
const ctx = new AudioContext();
const shots = await Promise.all([1, 2, 3].map(async (i) => {
  const data = await (await fetch(`sonidos/m4_disparo_${i}.wav`)).arrayBuffer();
  return ctx.decodeAudioData(data);
}));

function playShot() {
  ctx.resume();                       // el navegador exige un clic previo
  const src = ctx.createBufferSource();
  src.buffer = shots[Math.floor(Math.random() * shots.length)];
  src.playbackRate.value = 0.97 + Math.random() * 0.06;
  const gain = ctx.createGain();
  gain.gain.value = 0.6;
  src.connect(gain).connect(ctx.destination);
  src.start();
}
// llamar playShot() junto con play("Fire")
```

## Recarga y mecanismos
| Archivo | Reproducir junto con |
|---|---|
| `m4_recarga.wav` | `Reload` (ya va sincronizado, reproducir al empezar) |
| `m4_recarga_vacia.wav` | `ReloadEmpty` (igual) |
| `m4_montar.wav` | `Charge` (igual) |
| `m4_sin_balas.wav` | al apretar el gatillo sin balas |

Se cargan y reproducen igual que los disparos (decodeAudioData + BufferSource).
