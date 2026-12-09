# Taza granada · Office Warfare (three.js)

## Archivos
- `OWMug.glb`: taza, pedazos, café y animaciones.
- `sonidos/`: `taza_lanzar.wav`, `taza_golpe.wav` (rebote), `taza_explota.wav`.
- `visor.html`: para probarla. Servir la carpeta con `python3 -m http.server 8000`
  y abrir http://localhost:8000/visor.html (necesita internet para three.js).
- `vista_previa.png`
- `explosionCafe.js`: la explosión de café (ver más abajo).

## Datos
- Escala real en metros: 11 cm de alto (se puede agrandar en el juego).
- Origen en el CENTRO de la taza; el suelo está en y = -0.055 respecto a él.
- `Mug`: taza entera (hijos `Body`, `Handle`, `Coffee` y `Steam`, un punto para vapor).
- `Shards`: pedazos y gotas, ocultos por defecto (escala 0).

## Animaciones
| Clip | Duración | Qué hace |
|---|---|---|
| `Throw` | 0.5 s | gesto de lanzar en primera persona; soltar a los 0.33 s |
| `Explode` | 1.3 s | oculta la taza, muestra los pedazos y los hace volar y caer; café salpicado |

`Explode` supone la taza sobre un suelo plano y de pie: antes de reproducirlo,
poner la rotación del objeto en (0, 0, 0) y su `y` en suelo + 0.055.

## Cómo usarla como granada
```js
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";

const gltf = await new GLTFLoader().loadAsync("OWMug.glb");

function createMug() {                       // una copia por cada granada
  const obj = SkeletonUtils.clone(gltf.scene);
  const mixer = new THREE.AnimationMixer(obj);
  const clip = (n) => mixer.clipAction(THREE.AnimationClip.findByName(gltf.animations, n));
  return { obj, mixer, clip };
}

// 1) en la mano: reproducir Throw (LoopOnce) y sonar taza_lanzar
// 2) a los 0.33 s: ocultar la de la mano y crear otra en el mundo con velocidad
// 3) cada cuadro: velocidad.y -= 9.8 * dt; posicion += velocidad * dt; girarla
// 4) al chocar o pasada la mecha:
function explode(g) {
  g.obj.rotation.set(0, 0, 0);
  const a = g.clip("Explode");
  a.setLoop(THREE.LoopOnce);
  a.clampWhenFinished = true;
  a.reset().play();                          // + sonar taza_explota
}
// en el bucle: g.mixer.update(dt) para cada granada; quitarla a los ~5 s
```

## La explosión es de café (no de fuego)

No usar efectos de fuego. La explosión tiene dos partes que se lanzan a la vez:

1. La animación `Explode` del GLB: la loza partiéndose.
2. `explosionCafe.js`: el estallido de café, hecho con partículas.

### Cómo se crea el café
| Capa | Cómo está hecha | Qué cambiar |
|---|---|---|
| Gotas | 450 esferas en un `InstancedMesh`, con gravedad; se estiran al volar y se aplastan al tocar el piso | `gotas` |
| Estallido | sprites café y café con leche que crecen y se desvanecen (reemplazan al fuego) | llamadas a `humo(...)` |
| Vapor | sprites claros que suben despacio (reemplazan al humo) | última llamada a `humo(...)` |
| Onda | anillo en el piso que se expande en 0.35 s | `onda` |
| Charco | mancha irregular dibujada en un canvas, crece y al final se borra | `charco`, `duracion` |
| Pantalla | gotas sobre la vista del jugador si está cerca | `manchaPantalla(fuerza)` |

### Integrarlo
Copiar `explosionCafe.js` al proyecto (importa `three`).

```js
import { explosionCafe, manchaPantalla } from "./explosionCafe.js";

const efectos = [];

function detonar(granada, alturaSuelo) {
  explode(granada);                                   // pedazos + sonido
  const pos = granada.obj.position.clone();
  efectos.push(explosionCafe(scene, pos, { radio: 2.5, suelo: alturaSuelo }));
  const distancia = camera.position.distanceTo(pos);
  manchaPantalla(1 - distancia / 3.5);
}

// en el bucle
for (let i = efectos.length - 1; i >= 0; i--) {
  efectos[i].update(dt);
  if (efectos[i].terminado) { efectos[i].dispose(); efectos.splice(i, 1); }
}
```

`radio` es el alcance en metros y escala todo el efecto. En equipos lentos,
bajar `gotas` a 200. El charco supone piso plano y no detecta paredes.

Si la taza se agranda en el juego (`obj.scale`), recordar que el suelo de la
animación queda a `0.055 * escala` por debajo de su centro.

El daño, el radio de explosión, la física del vuelo, el humo y el sacudón
de cámara se programan en el juego.
