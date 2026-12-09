# Office Warfare · Personaje base (godín)

Personaje low poly con piezas intercambiables: **19 cabezas, 10 camisas, 8 pantalones, 8 pares
de zapatos y 6 accesorios**, todas sobre el mismo esqueleto (30 huesos) con las mismas 10 animaciones.
Unos 2,000 a 5,000 triángulos por personaje armado. Para three.js.

## Probarlo

```bash
python3 -m http.server 8000
```

Abrir `http://localhost:8000/crear.html` para armar un personaje, o `visor.html` para moverlo
(necesita internet por three.js).
**WASD** moverse · **Shift** correr · **C** agacharse · **Espacio** saltar · **1/2/3** arma ·
**Q** apuntar o bajar · **R/F** apuntar arriba/abajo · "Ver esqueleto" muestra los huesos.

## Archivos

| Archivo | Qué es |
|---|---|
| `OWPersonaje.glb` | Biblioteca de piezas, esqueleto y animaciones |
| `catalogo.json` | Lista de piezas, nombres, colores y tonos de piel |
| `crear.html` | Pantalla "Crear personaje" |
| `personaje.js` | Módulo listo: mezcla de animaciones, armas, pieles |
| `armas/` | Copia de la pistola y la M4 para el visor |
| `visor.html` | Ejemplo jugable |

## Piezas y recetas

Un personaje es una **receta** pequeña; en multijugador solo hay que enviar esto:

```json
{ "nombre": "Quesso", "cabeza": "queso", "torso": "polo", "piernas": "mezclilla",
  "zapatos": "tenis", "colores": { "torso": "#2e7d4f", "piel": "#d99f7c" } }
```

- Cabezas: `godin, chino, queso, galleta, payaso, auditor, calaca, chongo, aguacate, monitor,
  mantis, taco, concha, luchador, taza, cactus, tiburon, alien, foco`
- Torso: `camisa, polo, sudadera, saco, chaleco, jersey, guayabera, hawaiana, mandil, supergodin`
- Piernas: `vestir, mezclilla, shorts, deportivo, falda, cargo, pijama, charro`
- Zapatos: `vestir, tenis, botas, chanclas, pantuflas, huaraches, patines, payaso`
- Accesorio (campo `accesorio`): `ninguno, mochila, capa, garrafon, cangurera, armadura, alas`

Si el juego ya estaba abierto, recargar sin caché (Cmd+Shift+R) para ver las piezas nuevas.

`crear.html` guarda la receta en `localStorage` con la llave `owPersonaje`.

Para el juego: las cabezas grandes y los accesorios deben tener la **misma caja
de impacto** que las demás, para que nadie salga perjudicado por su disfraz.

## Animaciones

| Clip | Uso | Velocidad sin patinar |
|---|---|---|
| `Idle` | Quieto | |
| `Caminar` | Bucle | 1.2 m/s |
| `Correr` | Bucle | 2.8 m/s |
| `Agachado_Idle` / `Agachado_Caminar` | Bucle | 0.83 m/s |
| `Salto_Inicio` → `Salto_Aire` → `Salto_Caer` | Impulso, aire (bucle), caída | |
| `Apuntar_Pistola` / `Apuntar_Rifle` | Postura de tiro | |

Todas son **en el sitio**: el juego mueve al personaje (y la altura del salto la pone la física).

## Usarlo

```js
import { Personaje } from "./personaje.js";

const base = await Personaje.cargarBase("./");   // una sola vez
const godin = new Personaje(base, receta);       // uno por jugador
scene.add(godin.objeto);                         // objeto.position = los pies
godin.vestir({ cabeza: "payaso" });              // cambia solo lo que se indique
Personaje.alAzar(base.catalogo);                 // receta al azar (bots)

const pistola = (await loader.loadAsync("armas/OW2000.glb")).scene;
godin.armar(pistola, "pistola");                 // o "m4"; armar(null) la quita

// cada cuadro
godin.objeto.rotation.y = rumbo;                 // con 0 mira hacia +Z
godin.update(dt, { velocidad, atras, agachado, enSuelo, apuntando, mirarArriba });

godin.boca(vector);                              // posición de la boca del cañón
```

- `velocidad` en m/s, `mirarArriba` en radianes.
- Las piernas y el torso se animan por separado: se puede apuntar caminando o agachado.
- Cada jugador necesita su propia copia del arma (`pistola.clone()`).

## Con el escenario

Los pies del personaje son la misma `pies` que usa `nivel.mover` de `officewarfareScene`:
`godin.objeto.position.copy(pies)`. La cámara en primera persona va a ~1.65 de pie.

El juego del visor del edificio camina a 4 m/s y corre a 7. Estas animaciones se ven mejor
alrededor de 1.5 (caminar) y 3.5 (correr); más rápido, los pies patinan un poco.

## Esqueleto

`Root › Hips › Spine › Chest › Neck › Head`; por lado (`_L`, `_R`):
`Shoulder, UpperArm, LowerArm, Hand, Fingers, Thumb` y `UpperLeg, LowerLeg, Foot, Toe`.
`Elbow` y `Knee` son huesos de apoyo que giran la mitad para que el codo y la rodilla no se
aplasten; van animados en cada clip, no hay que moverlos a mano. El nodo `Arma` cuelga de
`Hand_R`.

## Lo que todavía no tiene

Animación de caer eliminado, recarga con las manos, moverse de lado (usa la de caminar),
agarre propio para la taza y cajas de impacto por parte del cuerpo.
