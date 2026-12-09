# ADR-006 · Edificio aportado por el usuario

Fecha: 2026-12-08. Estado: adoptada por solicitud expresa de incorporar `assets/scenario/officewarfareScene.zip`. No inicia automáticamente la fase 4.

## Recurso y adaptación

El paquete contiene un edificio de seis pisos, GLB de 7 147 980 bytes, 150 684 triángulos, 259 meshes glTF (309 mallas con geometría tras separar materiales en Babylon), 56 materiales, siete imágenes integradas y 48 clips. `nivel.json` aporta 570 cajas fijas, 24 puertas, 24 apariciones y posiciones de botones. Incluye seis WAV y no incluye fuente .blend. `import_map.py` valida rutas, cajas, GLB autocontenido y pares de clips; conserva ZIP/fuentes y hash sin alterar geometría. El visor HTML y nivel.js de Three.js no se ejecutan ni se publican. No se añade Three.js ni otra dependencia.

La escena Babylon existente usa +Z hacia delante. Los datos de origen usan coordenadas de Three.js: se transforman puntos a `(x,y,-z)` y cajas a Z min/max invertidos. El GLB se sitúa bajo un ancla con giro Y=π para producir esa misma transformación después de la conversión nativa del cargador. La iluminación es local; no depende de HDR, scripts o texturas en CDN. Solo se dibujan el piso actual y sus vecinos; la cabina permanece disponible y la azotea se muestra cerca del último piso.

## Contrato compartido y autoridad

`ArenaMap` separa definición de mapa, colisiones y apariciones del render. El catálogo permite `corporate-floor-practice` y `office-tower`. El edificio es la opción inicial del cliente; el mapa de práctica permanece seleccionable y mantiene sus regresiones. Elegir escenario recarga la sesión local; en sala se debe salir antes de cambiar. El servidor valida `mapId`, filtra salas por ese ID y rechaza unir por código con un mapa diferente.

Protocolo v3 incorpora `mapId` y `mapState` en snapshots e intenciones `interact` y `liftFloor` en entradas. Cliente y servidor deben actualizarse juntos. Los tokens de reconexión se separan por mapa. Referencia consultada: [Colyseus · filterBy](https://docs.colyseus.io/matchmaker#filter-by-filterby).

`MapRuntime` no conoce Babylon, audio, sockets ni reloj de pared. Decide puertas a partir de la posición y orientación oficiales, alcance, línea de visión, cooldown y presencia de cuerpos en el marco. Los botones de cabina solo funcionan desde dentro; destinos limitados a los seis pisos. El servidor conserva cola deduplicada, plazos, altura y pasajeros del ascensor; cierra antes de viajar, impide cerrar sobre cuerpos y solo abre en destino. Personas eliminadas o retiradas dejan de ser pasajeros. Durante el viaje el jugador permanece en su posición horizontal dentro de la cabina; no puede saltar o salir mientras se mueve.

La colisión de puertas conserva la caja cerrada durante toda la animación de apertura (0.7 s), y bloquea desde que empieza el cierre. Abiertas, las hojas se consideran decorativas, igual que en el código de referencia del paquete. El ascensor traslada pasajeros expresamente a través de las losas de la caja de ascensor de los datos de origen; los demás cuerpos no reciben esa excepción. Los tiros usan las mismas puertas/cajas oficiales que el movimiento, además de cuerpos vivos.

El controlador permite escalones de hasta 0.22 m únicamente en este mapa: sube, barre horizontalmente y busca apoyo sin atravesar techo. El mapa de práctica conserva el comportamiento sin subida automática. Predicción y servidor comparten el mismo paso; durante el transporte en ascensor se sigue el estado oficial y no se repite movimiento contra las losas intermedias.

## Presentación y límites

`building-scene.ts` muestrea los clips desde los ticks oficiales, mueve cabina y sus hojas y actualiza indicadores. Audio WAV con un grupo de seis reproductores y atenuación por distancia; no es todavía audio espacial completo ni oclusión acústica. Las posiciones de objetos de nivel.json se conservan como fuente: no se muestran armas recogibles o munición sin sistema de inventario asociado.

No se declara mapa equilibrado para competición, rendimiento de 60 FPS, LOD o compresión adicional. Falta medir ocho clientes con este edificio en hardware objetivo; la regresión de ocho contextos anterior permanece en el mapa de práctica. Tampoco se declara completa la fase artística/pipeline Blender o la partida FFA. La prueba de ascensor usa dos procesos reales de navegador; la subida de escaleras recorre las cinco conexiones de piso mediante simulación pura.

## Verificación

Validación de todas las apariciones y geometría; escaleras hasta piso seis; puertas por alcance, obstáculo y bloqueo de cierre; balas detenidas por puertas; destinos no permitidos; viaje y salida de ascensor; aislamiento de mapas y snapshots entre SDK reales; texturas, cambio de escenario, producción, dos navegadores y regresiones de combate. Resultados y capturas en PROGRESS, TESTING y evidence/office-tower.
