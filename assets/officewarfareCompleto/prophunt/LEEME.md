# Prop Hunt

## Probarlo

Correr el servidor desde la carpeta **de arriba** (`officewarfareCompleto`) y abrir
`http://localhost:8000/prophunt/visor.html`.

**WASD** moverse · arrastrar o flechas para mirar · **E** puertas y ascensor ·
**F** convertirte en lo que miras · **Q/R** girar · **T** inmóvil · **X** volver a ser godín.
**Nueva partida** cambia el reparto. **Probar de cazador** esconde 3 objetos falsos en tu piso
(clic para disparar).

## Archivos

| Archivo | Qué es |
|---|---|
| `OWNivelPH.glb`, `nivelPH.json` | El edificio sin muebles sueltos |
| `OWProps.glb` | Un modelo por objeto (`Prop_<id>`), origen en la base y al centro |
| `props.json` | Nombre, tamaño, tipo de lugar y qué tan seguido sale cada objeto por piso |
| `prophunt.js` | Reparto con semilla, puntería y disfraces |
| `sonidos/` | `transformar`, `encontrado`, `delator_grapadora`, `delator_telefono` |

## Usarlo

```js
import { Nivel } from "../escenario/nivel.js";
import { Props } from "./prophunt.js";

const nivel = await Nivel.cargar("./", "OWNivelPH.glb", "nivelPH.json");
const props = await Props.cargar("./", nivel);
scene.add(nivel.objeto);
props.repartir(semilla);        // misma semilla = mismo edificio en todas las máquinas

// convertirse
const p = props.apuntado(camera.position, direccion);     // null si no hay nada
const d = props.disfraz(p.id);  // { objeto, radio, alto, vida, caja(pies, giro) }
scene.add(d.objeto);
d.objeto.position.copy(pies);
nivel.mover(pies, vel, dt, { radio: d.radio, alto: d.alto });

// disparo de un cazador
const tJugador = Nivel.rayoCaja(origen, dir, d.caja(pies, giro));   // distancia o Infinity
const real = props.apuntado(origen, dir, 60);                       // objeto de verdad
const muro = nivel.rayo(origen, dir, 60);
```

Los objetos puestos están en `props.lista` (`id, piso, pos, giro, caja`) y ya cuentan para
las colisiones de `nivel.mover`.

## Cómo reparte

- Entre 40 y 52 intentos de objeto por piso (los escritorios llegan con su silla).
- Los muebles altos van de espaldas a un muro; lo demás en medio, dejando 0.65 m de paso.
- Nunca tapa puertas, ascensor, puntos de aparición ni puntos de armas.
- Cada piso tiene su tema (`props.json` → `pisos`).

Se probaron 60 semillas: ningún punto quedó sin acceso y ningún objeto encimado.
Si se cambia el reparto, **todos los jugadores deben tener la misma versión** de
`prophunt.js` y `props.json`, o verán edificios distintos.

## Detalles

- Las piñatas cuelgan del techo; disfrazado de piñata el jugador flota a esa altura.
- El visor es una demostración local: no hay jugadores reales ni reloj de ronda.
