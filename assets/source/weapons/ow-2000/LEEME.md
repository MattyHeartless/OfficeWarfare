# OW-2000 · pistola para Office Warfare (three.js)

## Archivos
- `OW2000.glb`: modelo, texturas (WebP) y animaciones, todo incluido.
- `visor.html`: para probar las animaciones.
- `vista_previa.png`

Para abrir el visor hay que servir la carpeta (con doble clic no carga el GLB):

    python3 -m http.server 8000

y entrar a http://localhost:8000/visor.html (necesita internet: three.js viene de un CDN).

## Datos
- Escala real en metros (unos 17 cm de largo).
- El cañón apunta a -Z (hacia donde mira la cámara); arriba es +Y.
- El origen está donde asienta la mano.
- Nodos: `Slide`, `Barrel`, `Frame`, `Trigger`, `Hammer`, `Magazine`, `SlideRelease`, `MagRelease`.
- Puntos para efectos: `Muzzle` (fogonazo) y `EjectPort` (casquillos).

## Animaciones
| Clip | Duración | Cuándo usarlo |
|---|---|---|
| `Fire` | 0.18 s | disparo normal |
| `FireLast` | 0.18 s | última bala: la corredera queda atrás (usar `clampWhenFinished`) |
| `Reload` | 1.67 s | recarga con bala en recámara |
| `ReloadEmpty` | 1.67 s | recarga tras `FireLast` |

No incluye manos, sonido, fogonazo, casquillos ni retroceso de cámara: eso va en el juego.

## Ejemplo
```js
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const gltf = await new GLTFLoader().loadAsync("OW2000.glb");
const gun = gltf.scene;
camera.add(gun);                      // arma en primera persona
scene.add(camera);
gun.position.set(0.12, -0.12, -0.35);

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
// fogonazo: gun.getObjectByName("Muzzle").getWorldPosition(v)
```

El material es metálico: para que se vea bien la escena necesita un `environment`
(por ejemplo `RoomEnvironment` con `PMREMGenerator`, como en `visor.html`).
