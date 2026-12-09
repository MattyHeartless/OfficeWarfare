# Office Warfare · Escenario (edificio de 6 pisos)

Edificio de oficinas completo y recorrible, hecho para three.js.

## Probarlo

Desde esta carpeta:

```bash
python3 -m http.server 8000
```

Abrir `http://localhost:8000/visor.html` (necesita internet: three.js se carga desde jsdelivr).

**WASD** caminar · **flechas** o arrastrar para mirar · **E** o clic: puertas y botones ·
**C** agacharse · **Shift** correr · dentro del ascensor, teclas **1-6** ·
botones de arriba para saltar de piso · **Vista maqueta** para ver el piso desde arriba.

## Archivos

| Archivo | Qué es |
|---|---|
| `OWNivel.glb` | El modelo, con las animaciones de las puertas y la cabina del ascensor |
| `nivel.json` | Colisiones, puertas, puntos de aparición y de objetos |
| `nivel.js` | Módulo listo para usar: carga, puertas, ascensor y colisiones |
| `visor.html` | Ejemplo jugable en primera persona |
| `sonidos/` | `puerta_abrir`, `puerta_cerrar`, `ascensor` (puertas), `ascensor_viaje`, `ascensor_llega`, `boton` |
| `vista_previa.png` | Los seis pisos vistos desde arriba |

## Los pisos

| Piso | Área | Detalles |
|---|---|---|
| 1 (PB) | Mantenimiento | Mesas de trabajo, herramientas, arsenal de escobas, tanque-carrito de limpieza, catapulta, "campo minado" de pisos mojados |
| 2 | Contabilidad | Muros de carpetas, calculadora gigante, cañones de monedas, bóveda de caja chica |
| 3 | Administración | Fortaleza de archiveros, ventanilla cerrada, turno 9999, sellos gigantes de DENEGADO, mapa de guerra |
| 4 | Recursos Humanos | Enfermería emocional, piñatas, pastel, trincheras de papel higiénico, costal "TU JEFE" |
| 5 | IT | Racks de servidores, alambre de púas de cables, radar, torres de pizza |
| 6 | Oficina del Jefe | Alfombra roja, trono, retrato oficial, golf, acuario, cuarto de pánico |

Los pisos miden 3.6 m de alto. Se sube por la escalera o por el ascensor.

## Coberturas

Cada piso tiene 14 coberturas además de sus muebles:

- **Altas (cubren de pie):** columnas, máquinas expendedoras, casilleros, tarimas de cajas, pizarrones.
- **Bajas (hay que agacharse):** escritorios volcados y muros de cajas de hojas.

Todas están en `colisiones`. Para agacharse: `nivel.mover(pies, vel, dt, { alto: 1.05 })`, bajar la
cámara a ~0.95 y no volver a levantarse mientras `nivel.choques(pies, 0.3, 1.7).length > 0`.

## Usarlo en el juego

```js
import { Nivel } from "./nivel.js";

const nivel = await Nivel.cargar("./");      // ruta donde están el glb y el json
scene.add(nivel.objeto);
nivel.alSonar = (nombre, pos, segundos) => reproducir(`sonidos/${nombre}.wav`, pos, segundos);
// `segundos` solo llega con ascensor_viaje: reproducirlo en bucle ese tiempo

// cada cuadro
nivel.update(dt);                            // animaciones de puertas
const enSuelo = nivel.mover(pies, velocidad, dt);  // colisiones y escalones
nivel.mostrarAlrededor(pies.y);              // oculta pisos lejanos

// al pulsar E (primero botones del ascensor, luego puertas)
camera.getWorldDirection(dir);
const boton = nivel.botonMirado(camera.position, dir);
if (boton) nivel.pulsar(boton); else nivel.usar(pies);
```

`pies` y `velocidad` son `THREE.Vector3`; `mover` los modifica. Medidas por defecto del
jugador: radio 0.3, alto 1.7, escalón 0.35, gravedad 18 (se cambian en el cuarto argumento).
El juego pone `velocidad.x/z` según los controles (y `velocidad.y` si quiere saltar).

Para balas y enemigos: `nivel.choques(punto, radio, alto)` devuelve las cajas que tocan,
incluidas las puertas cerradas.

`nivel.rayo(origen, dir, max)` da la distancia al primer muro o puerta cerrada,
`nivel.agregarCajas()` / `quitarCajas()` suman objetos a las colisiones (lo usa prop hunt).

## Puertas

24 en total. Cada una tiene dos animaciones en el GLB: `<nombre>_Abrir` y `<nombre>_Cerrar`.

- `Puerta_P1…P6_Escalera`, `_Cuarto`, `_Oficina` (según el piso)
- `Puerta_P6_Jefe` (doble)
- `Ascensor_P1…P6` (corredizas)

## Ascensor

Funciona entre los seis pisos, con botón de llamada en cada piso, botonera dentro de la
cabina e indicador de piso. `nivel.js` se encarga de todo:

- `nivel.llamar(piso)` (0 a 5) sirve para llamarlo y para viajar. Varias peticiones hacen fila.
- `nivel.botonMirado(origen, direccion)` y `nivel.pulsar(boton)` para usar los botones en 3D.
- `nivel.dentroCabina(pies)` y `nivel.ascensor.piso / .altura / .viaje` para consultar su estado.
- Quien se mueva con `nivel.mover` viaja con la cabina (jugadores y enemigos). Hay que seguir
  llamando a `mover` y a `update` en cada cuadro y no sobrescribir `pies.y`.
- No cierra si alguien está en la puerta. Al eliminar un personaje, llamar `nivel.olvidar(pies)`.
- En multijugador hay que sincronizar las llamadas a `llamar` y `usar` entre los clientes.

Las puertas del ascensor solo abren en el piso donde está la cabina. La cabina es el nodo
`Cabina`; sus puertas copian a las del piso, no tienen animación propia.

## nivel.json

Coordenadas de three.js (Y arriba), en metros.

```
pisos        [{ numero, nombre, y, nodo }]            numero empieza en 1
colisiones   [[minX, minY, minZ, maxX, maxY, maxZ]]   cajas fijas, sin puertas
puertas      [{ nombre, piso, tipo, caja, centro }]   tipo: abatible | corrediza | doble
apariciones  [{ piso, pos }]                          4 por piso
objetos      [{ tipo, piso, pos }]                    tipo: pistola | m4 | taza | municion
ascensor     { nodo, interior, botones, ... }         lo usa nivel.js
```

Ojo: en `puertas`, `apariciones` y `objetos`, `piso` empieza en **0** (0 = Mantenimiento).

`objetos` marca dónde poner las armas de los otros paquetes (no vienen dentro del edificio):

| tipo | Paquete |
|---|---|
| `pistola` | `OfficeWarfare_OW2000` |
| `m4` | `OfficeWarfare_M4` |
| `taza` | `OfficeWarfare_Taza` |
| `municion` | sin modelo todavía |

## Iluminación y rendimiento

El GLB **no trae luces ni sombras horneadas**. Para que se vea como en el visor:
`ACESFilmicToneMapping`, `scene.environment` con `RoomEnvironment` y una `HemisphereLight`
(los valores exactos están al inicio de `visor.html`).

Unos 151 mil triángulos en total; `mostrarAlrededor` solo dibuja el piso actual y sus vecinos.
Los nodos son `Piso1`…`Piso6`, `Cabina` y `Azotea`.
