# Progreso

## Corrección solicitada · conexión de salas por el túnel

1. **Objetivo.** Entrar a salas desde la URL pública del cliente.
2. **Alcance.** Ruta HTTP y WebSocket de desarrollo y arranque del servidor de partidas.
3. **Decisiones.** ADR-011. Un túnel a 5173 transporta frontend y salas mediante /game.
4. **Archivos.** Configuración Vite, NetworkManager, servidor, .env.example, pruebas de orígenes y comprobación de conexión por navegador.
5. **Implementación.** El cliente de desarrollo calcula el endpoint con el origen de la página. Vite reenvía a 127.0.0.1:2567. El servidor valida los orígenes HTTPS de subdominios de trycloudflare.com y conserva la lista explícita configurable.
6. **Pruebas.** Tipos, 91 unitarias e integración, build y 12 E2E aprobados. Comprobación de salas y resultados de navegador en TESTING.
7. **Resultados.** Dos clientes comparten sala, movimiento oficial e identidad tras reconexión mediante /game, tanto en localhost como en la URL HTTPS pública de Cloudflare. Se levantó el servidor de 2567 que estaba apagado.
8. **Limitaciones.** El servidor de partidas debe seguir ejecutándose. Una VITE_GAME_SERVER_URL explícita sustituye la dirección automática.
9. **Aceptación.** Conexión HTTP y WebSocket por el mismo origen comprobadas con dos contextos de navegador.
10. **Roadmap.** Corrección de acceso de desarrollo. Fase 4 pendiente.


## Corrección solicitada · acceso por Cloudflare Tunnel

1. **Objetivo.** Cargar el cliente desde el dominio del túnel.
2. **Alcance.** Configuración del servidor de desarrollo Vite.
3. **Decisiones.** Autorizar los subdominios de trycloudflare.com solicitados y escuchar en todas las interfaces.
4. **Archivos.** apps/client/vite.config.ts, script dev del cliente y documentación de ejecución.
5. **Implementación.** defineConfig con server.host y server.allowedHosts. El script dev permite usar la configuración y conserva el puerto 5173.
6. **Pruebas.** Tipos, 87 unitarias e integración, compilación y 12 E2E aprobados. Comprobaciones de navegador registradas en TESTING.
7. **Resultados.** Host actual y otro subdominio del túnel responden 200. Un dominio ajeno responde 403. La URL pública devuelve el HTML del juego.
8. **Limitaciones.** La comprobación de acceso corresponde al frontend. La conectividad de las salas depende del endpoint y de los orígenes del servidor de juego.
9. **Aceptación.** Vite reiniciado en 5173 y bloqueo de host resuelto.
10. **Roadmap.** Corrección de la herramienta de desarrollo. Fase 4 permanece pendiente.


## Incorporación solicitada · equipamiento y pose remota

1. **Objetivo.** Completar la presentación remota del personaje con pistola, mirada y transiciones.
2. **Alcance.** OW-2000 en el agarre Arma, capas de torso y piernas, inclinación de columna, mezcla de locomoción, clips del mecanismo y destello por disparos confirmados.
3. **Decisiones.** ADR-010. Presentación local derivada del estado oficial existente. Biblioteca de arma compartida y copias de animación por jugador.
4. **Archivos.** RemoteAvatars, AvatarAnimationLayer, comprobación de red y evidencia remote-equipment.
5. **Implementación.** Torso con postura Apuntar_Pistola y piernas con locomoción. Mezcla exponencial entre clips. Spine y Chest siguen el pitch con compensación de postura agachada. El arma está en el espacio del agarre glTF, con clips Fire, FireLast, Reload y ReloadEmpty según contadores confirmados.
6. **Pruebas.** Tipos, 87 unitarias e integración, compilación y 12 E2E aprobados. Resultados registrados en TESTING. Comprobación de dos clientes con alineación de cañón, disparo y recarga oficiales.
7. **Resultados.** Captura del observador en evidence/remote-equipment/remote-pistol.png. La orientación del cuerpo ahora coincide con el avance y el arma.
8. **Limitaciones.** La recarga anima el mecanismo del arma. El paquete carece de clip de recarga de manos y de eliminación. El torso conserva la postura armada, también al correr. Los ciclos de pasos pueden deslizarse a velocidades altas. Conectar a mitad de una acción comienza con el arma en reposo hasta la siguiente acción confirmada.
9. **Aceptación.** Agarre del arma, dos capas independientes, mirada vertical, transición de locomoción, destello y mecanismo desde contadores oficiales comprobados. Se conserva identidad y aspecto al reconectar.
10. **Roadmap.** Mejora solicitada de presentación. Fase 4 pendiente y criterios restantes de fase 5 abiertos.


## Incorporación solicitada · personajes compartidos

1. **Objetivo.** Mostrar en sala el personaje elegido en el editor.
2. **Alcance.** Receta cosmética validada, envío al conectar, conservación al reconectar y modelos remotos con animación de movimiento.
3. **Decisiones.** Catálogo compartido en game-config, protocolo 4 y datos de apariencia asociados a cada jugador oficial. ADR-009.
4. **Archivos.** characters.ts, protocolo, simulación, ArenaRoom, NetworkManager, RemoteAvatars, diagnóstico y comprobación de red.
5. **Implementación.** Una biblioteca GLB por escena con esqueletos y animaciones por jugador. Materiales independientes, piezas ocultas según receta, giro del modelo, reposo, caminar, correr, agacharse y salto a partir de posición y velocidad oficiales.
6. **Pruebas.** Tipos y 87 pruebas unitarias e integración aprobados. Compilación cliente y servidor aprobada. Resultados de navegador en TESTING.
7. **Resultados.** Dos clientes verifican cabezas y colores distintos y el cambio de animación de otro jugador.
8. **Limitaciones.** La selección se aplica al conectar a una sala. Quedan pendientes arma en mano remota, apuntado del torso, mezcla suave de clips, animación de recarga y eliminación. Los pies pueden deslizarse a velocidades altas.
9. **Aceptación.** Aspecto validado y replicado, poses y colores independientes y representación desde el movimiento oficial. La apariencia no modifica las cajas de impacto.
10. **Roadmap.** Incorporación solicitada de personaje remoto. La fase 4 y los demás criterios de fase 5 siguen pendientes.


## Incorporación solicitada · creador local de personaje

1. **Objetivo.** Incorporar el editor de la demo al menú de Office Warfare.
2. **Alcance.** Vista previa 3D, selección de cinco categorías, colores, miniaturas, aspecto aleatorio, importación explícita desde la demo y guardado local.
3. **Decisiones.** React gestiona la selección. Babylon carga y anima el GLB en una escena del editor. Se guarda una receta cosmética validada por catálogo y un formato versionado en el navegador. Ver ADR-008.
4. **Archivos.** `CharacterCreator.tsx` y sus estilos, `character-preview.ts`, `character-catalog.ts`, GLB y catálogo aportados, registro de procedencia y `character-creator.spec.ts`.
5. **Implementación.** El editor se abre desde el menú, permite girar y acercar el personaje, cambia las piezas y colores al instante, restaura el aspecto al volver y permite cerrar con Escape. La receta copiada de la demo se aplica al borrador para guardarla desde el juego.
6. **Pruebas.** `pnpm typecheck`, build de ambos servicios y 83 pruebas unitarias y de integración aprobadas. Las 12 pruebas E2E aprobadas en Chrome, incluidas las dos nuevas del creador. Ver `docs/TESTING.md` para resultados de la suite y reproducción.
7. **Resultados.** En producción, Chrome cargó el GLB local y mostró miniaturas distintas, creó un aspecto al azar y guardó la selección en una ventana de escritorio con WebGL2 y una ventana estrecha con WebGPU.
8. **Limitaciones.** El guardado pertenece al navegador y a la dirección desde la que se sirve el juego. El personaje se usa en el editor. Falta aplicarlo al avatar en una sala.
9. **Aceptación.** Verificados carga del modelo, cambio de piezas y colores, guardado tras recarga, descarte con Escape e importación de una receta válida. Los identificadores desconocidos se rechazan.
10. **Roadmap.** Incorporación adelantada de presentación. La fase 4 permanece pendiente. En la fase de personaje quedan la representación remota y la validación de la apariencia por el servidor, además del resto del alcance de fase 5.

## Incorporación solicitada · audio de disparo OW-2000

Fecha: 2026-12-08. El usuario pide sonido de disparo y autoriza publicar el proyecto en MattyHeartless/OfficeWarfare.

1. **Objetivo:** sustituir el tono provisional por un efecto de disparo propio de la OW-2000.
2. **Alcance:** WAV original, recurso por arma, activación por gesto, reproducción tras confirmación, volumen por distancia 3D y balance estéreo remoto, límite/limpieza de voces. Recarga mantiene tono provisional.
3. **Decisiones:** ADR-007; generación determinista sin medios externos, un buffer decodificado y hasta doce voces. Sin nuevas dependencias, cambios de red o reglas de combate.
4. **Archivos:** generate_weapon_audio.py, fire.wav, audio.json y manifest/procedencia; catálogo/URLs; CombatAudio; CombatPresentation/GameSession; pruebas PCM/mezcla, navegador y duelo; exportador y docs.
5. **Implementación:** sonido local centrado, remoto según posición y vista, atenuación vertical y horizontal hasta 40 m. AudioContext se activa al entrar. Fuentes se liberan al acabar y la más antigua se retira al superar el límite. Mantener click no repite el disparo semiautomático.
6. **Pruebas:** tipos, 83 unitarias/integración, build, 10 E2E, tres de producción y un duelo real de audio remoto aprobados: **97 comprobaciones automatizadas**. El emisor y receptor reproducen cuatro disparos oficiales con dirección/atenuación. No se repite la suite multijugador completa para esta modificación.
7. **Resultados:** WAV de 0.32 s, mono PCM16/44.1 kHz, 28 268 bytes; hash/procedencia en assets/source/weapons/ow-2000/audio.json. [Evidencia separada](evidence/ow-2000-audio/verification.json), generada con `node tools/record-phase-evidence.mjs --audio=ow-2000`, conservando fases anteriores.
8. **Limitaciones:** sin HRTF, oclusión, reverberación de sala o ajustes de volumen; sujeto a permisos/volumen del navegador y sistema. No es grabación de un arma comercial. El combate sigue usando confirmación del servidor.
9. **Aceptación:** aprobada: archivo local original, reproducción real por disparo, sin repetición al mantener click, dirección/distancia de terceros, doce voces como máximo y liberación al terminar. Duelo real y producción aprobados; persisten límites del punto 8.
10. **Roadmap:** mejora de presentación de fase 3; fase 4 sigue pendiente. Publicación solicitada del árbol actual, con recursos y documentación; sin desplegar hosting de producción.

## Incorporación solicitada · edificio de seis pisos

Fecha: 2026-12-08. Solicitud expresa de integrar `assets/scenario/officewarfareScene.zip`, antes de fase 4.

1. **Objetivo:** usar el escenario como mapa jugable local y multijugador, conservando el prototipo anterior.
2. **Alcance:** GLB, texturas, 570 cajas, 24 apariciones, 24 puertas, 48 clips, seis áreas, escalones, ascensor oficial y audio WAV. Selector funcional y salas separadas por mapa. Sin recogida de objetos ni ciclo FFA.
3. **Decisiones:** catálogo ArenaMap, adaptador `(x,y,-z)`, MapRuntime puro, protocolo v3, filtro por mapId y tokens separados. Escalones de 0.22 m solo en este mapa. Luces locales y visibilidad por piso. ADR-006; sin dependencias nuevas ni Three.js.
4. **Archivos:** import_map.py; assets/source y optimized/environments/office-tower; procedencia; office-tower-data.ts y maps.ts; simulación de mapa/arena/movimiento; protocolo; sala/filtro servidor; predicción/red/entrada/sesión; building-scene.ts; selector/HUD; pruebas puras, SDK, E2E, producción y dos navegadores; exportador y docs.
5. **Implementación:** edificio inicial con OW-2000; E usa puertas/botones desde pose oficial; 1–6 elige piso dentro de cabina. Puertas, bloqueo de cuerpos, espera y transporte sincronizados. Escaleras sin saltar. Armas y movimiento comparten cajas. Pisos lejanos ocultos; ZIP/GLB sin alterar. .blend no incluido.
6. **Pruebas:** `pnpm check:all` aprobado: tipos, builds, **81 unitarias/integración, 9 E2E, 3 de producción y 5 escenarios multijugador: 98 pruebas**. Incluye cerrar/avanzar en el mismo tick y viaje/salida al sexto piso en dos procesos de navegador. Comprobación LAN adicional aprobada por IP: dos contextos en el edificio, misma sala, HTTP 200, WebSocket y Pointer Lock; [lan.json](evidence/office-tower/lan.json). No acredita otro equipo físico ni cuenta intentos fallidos como aprobados.
7. **Resultados:** [informe consolidado](evidence/office-tower/verification.json), [primera persona](evidence/office-tower/office-tower-first-person.png), [producción](evidence/office-tower/office-tower-production.png) y [sexto piso](evidence/office-tower/office-tower-sixth-floor.png). `node tools/record-phase-evidence.mjs --map=office-tower` conserva historia previa. Versión nueva levantada en http://10.10.30.28:5173/ mediante `pnpm dev:lan` al entregar.
8. **Limitaciones:** sin balance competitivo, LOD, recogida de armas o editor. Hojas abiertas sin collider fino; caja cerrada bloquea toda la apertura. Pasajeros quietos horizontalmente durante viaje. Audio atenuado, sin espacialización/oclusión completas. Falta medir ocho navegadores con este edificio en hardware objetivo; la regresión de ocho contextos conserva el mapa anterior. No se acredita 60 FPS.
9. **Aceptación:** aprobada dentro del alcance: geometría/texturas locales, 24 apariciones libres, escaleras hasta seis pisos, autoridad/sincronización de puertas/ascensor, salida de cabina y mapa anterior conservado. Regresión completa y evidencia archivadas. Persisten los límites del punto 8.
10. **Roadmap:** incorporación de contenido solicitada; fase 4 pendiente. No se declaran completas fases 5, 8 o 9 por importar este paquete.

## Fase 3 · OW-2000 y combate libre

Fecha: 2026-12-08. El usuario autorizó continuar y pidió elevar el arma, corregir su orientación y permitir pruebas por IP en la red local.

1. **Objetivo:** cerrar el primer ciclo de combate con autoridad del servidor y conservar el recorrido multijugador.
2. **Alcance:** OW-2000 semiautomática, ADS, cargador/reserva, recarga, impactos bloqueados por sólidos, salud, eliminación única, reaparición libre, protección temporal y contadores individuales. Sin reloj, victoria o revancha de fase 4.
3. **Decisiones:** simulación pura compartida, balance en game-config, protocolo v2, plazos en ticks, movimiento antes de combate y desempate estable por ID. Presentación separada. ADR-005 documenta límites de latencia y orden de disparos. Sin dependencias nuevas.
4. **Archivos:** simulation/combat.ts y arena.ts; game-config/index.ts y weapon-assets.ts; protocol/index.ts; InputManager, NetworkManager, GameSession, WeaponModel, RemoteAvatars y nuevo CombatPresentation; App/CSS; pruebas de combate puras, GLB, SDK, E2E y duelo; tools/dev-lan.mjs y exportador de evidencia; README y documentación relacionada.
5. **Implementación:** click izquierdo dispara una vez; derecho apunta; R recarga; 12/60 balas, 25 de daño y 100 de vida; aparición a partir de 3 s con 1 s de protección. El servidor rechaza daño/inventario inventados. Reconectar conserva recursos. Cliente reproduce clips, destello, impactos reutilizados y audio sintético original. Cuerpo eliminado se oculta e inmoviliza. Arma elevada a Y -0.065 y girada π en Y; boca por delante de Hammer comprobada. Script `pnpm dev:lan` detecta IP física y configura ambos servicios y orígenes admitidos.
6. **Pruebas:** `pnpm check:all` aprobado: tipos, ambos builds, 73 unitarias/integración, 8 E2E, 2 de producción y 4 escenarios multijugador; **87 pruebas**. Comprobación LAN adicional aprobada por IP con dos contextos, misma sala y Pointer Lock. No acredita todavía acceso físico desde otro equipo.
7. **Resultados verificables:** pruebas ejecutables en tests/unit/combat.test.ts, integration/multiplayer.test.ts, integration/weapon-asset.test.ts, e2e/combat.spec.ts y multiplayer/arena.spec.ts. [Evidencia archivada](evidence/phase-3/verification.json), [vista normal](evidence/phase-3/weapon-raised-wide.png), [ADS](evidence/phase-3/weapon-aim-wide.png) y [LAN](evidence/phase-3/lan.json). Se conserva con `node tools/record-phase-evidence.mjs --phase=3`, sin sobrescribir fases anteriores.
8. **Limitaciones:** sin compensación histórica de latencia, predicción de disparos, rig/manos/arma remota, casquillos, arsenal, equipos o partidas completas. Audio inicial sintético con atenuación por distancia, sin espacialización completa. Cajas uniformes sin daño por zonas. No se acredita rendimiento objetivo ni render WebGPU adicional.
9. **Aceptación:** aprobada para el alcance de fase 3: combate e inventario resueltos oficialmente; paredes bloquean; cadencia/estados restringidos; una sola eliminación por cuerpo; reaparición válida; cliente manipulado no otorga daño/puntos; duelo en dos procesos y regresión completa aprobados. Los límites del punto 8 permanecen abiertos.
10. **Roadmap:** fase 3 cerrada dentro del alcance documentado; fase 4 pendiente y no iniciada automáticamente. Acceso LAN es herramienta de prueba local, no despliegue público de producción. Sesión activa en http://10.10.30.28:5173/ al entregar.

## Incorporación solicitada · modelo inicial OW-2000

Fecha: 2026-12-08. Solicitud expresa del usuario después de fase 2. Preparación visual para fase 3; no se declara completado combate ni pipeline Blender de fase 5.

1. **Objetivo:** utilizar el modelo y animaciones entregados como primer recurso de equipamiento.
2. **Alcance:** importación segura del ZIP, conservación de fuente, registro de procedencia, catálogo, vista de primera persona, animaciones y validación Babylon/navegador.
3. **Decisiones:** GLB 2.0 autocontenido, loaders 9.39.0 compatibles con core 9.39.0, escena/cámara propias para equipamiento, iluminación local y reproducción de clips por tiempo real. Sin Three.js/CDN. Metadatos y URL por ID facilitan incorporar nuevos modelos; ver ADR-004.
4. **Archivos:** fuente y exportación en assets/{source,optimized}/weapons/ow-2000; manifest/inspection/LICENSES; tools/asset-pipeline/{import_weapon.py,record-weapon-evidence.mjs}; weapon-assets.ts, weapon-resources.ts, weapon-model.ts; integración en sesión, monitor, UI y estilos; prueba de importación y E2E; manifests/lockfile y documentación.
5. **Implementación:** OW-2000 visible al capturar mouse, con posición de apuntado y balanceo de equipamiento. Fire, FireLast, Reload y ReloadEmpty reproducibles en inspector solo de desarrollo; reset restaura pose inicial. Se validan Muzzle/EjectPort. El modelo se dibuja al jugar o usar inspector, sin gastar un pase PBR detrás de todos los menús. No cambia mensajes o autoridad de movimiento.
6. **Pruebas:** `pnpm check:all` aprobado: 62 unitarias/integración, 7 E2E, 2 de producción y 3 escenarios multijugador, total **74**. Incluye GLB real, WebP, cuatro clips, pose final FireLast, reset, captura, cero peticiones externas y ocho contextos con el recurso cargado. Instalación congelada también aprobada. [Evidencia](evidence/ow-2000/verification.json) y [captura](evidence/ow-2000/first-person.png), conservando historial de fase 2.
7. **Resultados:** GLB de 1 989 580 bytes, 11 770 triángulos, 8 meshes, un material y tres imágenes WebP integradas. SHA-256 preservado en manifest/inspection. El ZIP no se modificó ni se ejecutó su visor HTML.
8. **Limitaciones:** sin .blend, manos, sonidos, efectos o LOD en el paquete. Modelo de primera persona; representación equipada en personajes remotos y combate llegarán al implementar sus sistemas. Términos de redistribución separados no adjuntos, uso en este proyecto autorizado expresamente. Rendimiento gráfico definitivo no acreditado.
9. **Aceptación:** modelo inicial registrado y visible; clips/sockets/texturas probados; datos/presentación separados de simulación; recurso local en build; inspector ausente en producción; regresiones verificadas sin bots.
10. **Roadmap:** fase 3 preparada con recurso inicial real; faltan estados de arma, inventario, munición, daño virtual, eliminación y reaparición. Fase 5 completa sigue pendiente.

## Fase 2 · recorrido multijugador implementado y verificado

Fecha: 2026-12-08. El usuario autorizó continuar tras fase 1. Fases 3–10 no iniciadas.

### 1. Objetivo
Conectar navegadores a salas con movimiento oficial del servidor, respuesta local inmediata, representación de otros jugadores y reconexión sin duplicar identidad.

### 2. Alcance
Salas automáticas de ocho invitados, nombre validado, colisiones con mapa/personas, snapshots 15 Hz, simulación 30 Hz, predicción/reconciliación, interpolación remota, RTT/diagnóstico, reserva de 15 s, recuperación tras recarga y salida voluntaria. Práctica individual conservada. Sin armas, salud, puntuación, equipos o ciclo de partida.

### 3. Decisiones técnicas
ArenaSimulation pura por sala; ArenaRoom como adaptador Colyseus; InputGate para secuencias/cuota/colas; mensajes ArenaSnapshot explícitos con Zod. esbuild empaqueta paquetes TS del servidor en JS ESM, con Colyseus externo, ejecutable sin tsx. Se usa setFixedTimestep y luego patchRate=null para evitar doble ticker de la versión instalada. Cliente con NetworkManager, MovementPredictor y SnapshotBuffer separados; React no actualiza entidades por frame. Fondo de menú limitado a 15 dibujos/s, sin frenar simulación/red. ADR-003 documenta alternativas y límites.

### 4. Archivos creados o modificados
- Servidor: arena-room.ts, input-gate.ts, server.ts, main.ts y manifest; se sustituye tsconfig de emisión por tools/build-server.mjs.
- Compartidos: configuración de sala/timing, spawns, esquema de snapshot/ping/entrada neutra y simulation/src/arena.ts.
- Cliente: network/{network-status,network-manager,predictor,snapshot-buffer}.ts; game/remote-avatars.ts; integración en game-session, input-manager, practice-scene; UI/estilos de recorrido compartido.
- Pruebas: network-core.test.ts, integration/multiplayer.test.ts, helpers/network-proxy.ts, multiplayer/arena.spec.ts y nuevo caso de producción; regresión de captura de mouse en shell.spec.ts.
- Herramientas/configuración: playwright.multiplayer.config.ts, scripts raíz, lockfile, .env.example, .gitignore, recorder de evidencia, documentación y ADR-003.

### 5. Implementación realizada
El servidor asigna identidad, nombre/slot y spawn físicamente libre; nunca acepta posición final o un ID ajeno como autoridad. Simula un paso por persona y tick y publica estado completo. Valida tamaño, forma, frecuencia, secuencia y origen de WebSocket; aísla salas y libera estados/colas al salir. Cliente envía intenciones, repite pendientes sobre confirmaciones y dibuja avatares de oficina provisionales interpolados. Ping mide RTT real. El token de reconexión permanece en sessionStorage, fuera de logs/diagnóstico/evidencia. Durante corte se limpian entradas y al volver se reconstruye estado; al abrir pausa la sala sigue avanzando. No se ofrece reinicio local de posición dentro de una sala.

### 6. Pruebas ejecutadas
`pnpm check:all` aprobado: tipos estrictos, **61 pruebas unitarias/integración**, build de ambas apps, **6 E2E del recorrido**, **2 del build de producción** y **3 escenarios multijugador**. Total **72 pruebas**. Instalación congelada desde caché también aprobada.

SDK real valida autoridad, reloj, ocho plazas/novena rechazada, aislamiento, cuotas, payload, origen, nombres, reconexión y expiración. Navegadores reales en dos procesos: movimiento visto por otra persona, contacto entre cuerpos, corte TCP de 5 s, recarga con misma identidad y ocho contextos con siete avatares remotos cada uno. Proxy TCP aplica RTT 0/80/150/250 ms y jitter, sin modificar estados del juego. Posición predicha/oficial converge a menos de 5 cm tras frenar.

### 7. Resultados verificables
[Evidencia JSON](evidence/phase-2/verification.json), [dos clientes](evidence/phase-2/two-players.png), [ocho clientes](evidence/phase-2/eight-players.png), [cliente/servidor compilados](evidence/phase-2/production-shared.png) y [vista compartida sin menú](evidence/phase-2/shared-preview.png). Con ocho clientes: 29.04 Hz de servidor y último paso ~0.319 ms. RTT de muestras: 1.9/129.4/153.2/271.4 ms para los cuatro perfiles; colas pendientes 2/6/7/10, sin crecimiento sin límite. Son muestras breves, no percentiles o certificación de carga.

`pnpm dev` arranca cliente y servidor. Elegir Oficina en grupo → nombre → Conectar a una sala → Entrar a la sala; repetir desde otro navegador. Salir de la sala vuelve a práctica local. Las suites usan el servidor compilado real; no se depende de un cargador TS en producción.

Arranque conjunto comprobado en Windows tras corregir las comillas del filtro del script raíz: cliente HTTP 200 en 127.0.0.1:5173 y servidor escuchando en 127.0.0.1:2567. Captura adicional obtenida desde ambos servicios en desarrollo; los dos invitados de la captura salieron voluntariamente al terminar. Los servicios quedan en ejecución para revisión.

### 8. Limitaciones
Avatares procedurales provisionales, AABB y retraso fijo de interpolación. Posibles correcciones de contacto bajo latencia; sin lag compensation de combate. Reserva en memoria de 15 s, sin recuperación después de reinicio de servidor. Cuota por IP/creación de salas, hosting WSS, partidas humanas y carga de muchas salas pendientes. WebGPU y 60 FPS en equipo objetivo siguen sin acreditar. Menú limitado a 15 FPS; los ocho clientes se probaron con resolución reducida/SwiftShader. El aviso de chunk Vite grande permanece visible.

### 9. Criterios de aceptación

| Criterio F2 | Estado |
|---|---|
| Salas autoritativas e identidad asignada por servidor | Verificado |
| Movimiento compartido, colisión con mapa/personas y spawn seguro | Verificado en reglas y navegadores |
| Predicción, confirmación, replay e interpolación | Verificado |
| Ocho clientes reales, siete remotos por cliente, salas aisladas | Verificado: ocho contextos en dos procesos |
| Entradas inválidas, antiguas, excesivas o demasiado grandes rechazadas | Verificado con SDK/WebSocket real |
| Desconexión, reconexión, recarga y expiración | Verificado; corte 5 s, expiración con reserva reducida en integración |
| RTT/jitter y estabilidad del reloj | Verificado en perfiles breves, Hz real >27 |
| Servidor JS y cliente de producción conectados, sin herramientas internas | Verificado |
| Sesiones humanas, ocho equipos físicos y carga prolongada | Pendiente; no declaradas como realizadas |

### 10. Roadmap actualizado
F0–F2: bases y alcance funcional implementados/verificados, con pendientes de entorno/rendimiento explícitos. F3–F10: no iniciadas. Siguiente entrega: primera arma configurable y combate autoritativo (munición, recarga, impactos virtuales, salud, eliminación/reaparición). No se avanzó automáticamente a ella.

## Historial · Fase 1 · FPS Core local implementado

Fecha: 2026-12-08. Continuación autorizada por el usuario. Fases 2–10 no iniciadas.

### 1. Objetivo
Recorrer una oficina de prueba en primera persona con controles responsivos, colisión compartible y medidas reales de render.

### 2. Alcance
Motor WebGPU con alternativa WebGL2; mapa Corporate Floor de práctica; caminar, correr, salto, agachado, desplazamiento lateral/diagonal/atrás, mouse, zoom de vista, pausa y pérdida de foco. Ajustes de FOV horizontal, sensibilidad, escala de render, sombras y balanceo. Sin combate ni conexión a sala.

### 3. Decisiones técnicas
Movimiento puro a 30 Hz, estado inmutable y barrido AABB por ejes, sin dependencia física adicional. Colisión separada del decorado; no hay rampas ni autoescalón. Render interpolado, orientación inmediata y altura/zoom suavizados. Cola de salto conserva toques entre pasos. React recibe medidas a 4 Hz. Canvas propiedad del adaptador permite reemplazar un contexto WebGPU fallido por uno WebGL2. ADR-002 explica límites y alternativas.

### 4. Archivos creados o modificados
- packages/game-config: fpsConfig, ajustes y BoxCollider en src/index.ts; src/practice-map.ts y exportación de subruta.
- packages/simulation: src/movement.ts, src/collision.ts y exportaciones en index.ts.
- apps/client/src/game: render-engine, engine-selection, fixed-loop, input-manager, camera-controller, practice-scene, game-session y performance-monitor.
- apps/client/src/ui/App.tsx; main.tsx, style.css e index.html.
- tests/unit/movement.test.ts y fps-loop.test.ts; tests/e2e/shell.spec.ts; tests/production/arena.spec.ts.
- playwright.config.ts, playwright.production.config.ts, scripts raíz, .gitignore y tools/record-phase-evidence.mjs.
- README y documentación de arquitectura, sistemas, entorno, pruebas, rendimiento, progreso, roadmap, decisiones, despliegue, arte y problemas conocidos; evidencia en docs/evidence/phase-1.

### 5. Implementación realizada
Escenario procedural propio con recepción, estaciones de trabajo, monitores, sillas, divisores, plantas, ventanales, señalización, plataformas y paso bajo. Geometría estática fusionada por material; sombras opcionales precalculadas. Suelo, paredes, techos y muebles bloquean mediante datos compartidos. La cámara no atraviesa el techo durante la transición de postura. Menú inicial, pausa y retorno al spawn tienen comportamiento real. HUD muestra FPS/tiempo de frame y motor; diagnóstico ampliado y snapshot de solo lectura disponibles únicamente en desarrollo.

### 6. Pruebas ejecutadas
`pnpm check:all`: tipos estrictos, 42 pruebas unitarias/integración, build de ambas apps, seis pruebas E2E con teclado/mouse reales y una prueba del artefacto de producción. Capturas revisadas visualmente. La suite E2E se actualizó para aproximarse lentamente al pasillo y evitar que la demora de control del navegador desalineara la entrada.

Prueba WebGPU específica con PW_WEBGPU=1: requestDevice falla por dxcompiler.dll, Windows error 87. Se comprobó caída real a WebGL2 después del fallo de inicialización; no se marca render WebGPU como aprobado.

### 7. Resultados verificables
`pnpm --filter @office/client dev` abre el recorrido en localhost:5173. `pnpm check:all` reproduce la verificación principal. `node tools/record-phase-evidence.mjs` archiva solo reportes aprobados y capturas existentes. Evidencia: [verificación JSON](evidence/phase-1/verification.json), [menú](evidence/phase-1/menu.png) y [oficina de producción](evidence/phase-1/production-office.png). TESTING conserva alcance, condiciones y comandos.

### 8. Limitaciones
WebGPU sin render acreditado por fallo de entorno; 60 FPS y hardware objetivo pendientes de medición específica. AABB cuadrado, sin pendientes, autoescalón ni colisión detallada bajo mesas. Arte provisional, sin brazos, armas, personajes, audio o red. Ajustes solo de sesión. El aviso de Vite por tamaño del chunk del motor sigue visible. Blender y Docker no intervienen en esta fase y no se modificaron.

### 9. Criterios de aceptación

| Criterio F1 | Estado |
|---|---|
| Movimiento completo, diagonal normalizada, aceleración y frenado | Verificado en simulación y navegador |
| Gravedad, suelo, salto y toque rápido | Verificado |
| Pared delgada, deslizamiento, plataforma, techo y paso bajo | Verificado; collider AABB explícito |
| Pointer Lock, mouse, Esc y limpieza al perder foco | Verificado |
| Cámara interpolada, transición de postura, FOV/zoom y ajustes | Verificado |
| Render WebGL2 y fallback automático, incluso tras fallo de init | Verificado |
| Render WebGPU | Pendiente en entorno compatible |
| Diagnóstico real, sin herramientas internas en producción | Verificado |
| Meta de rendimiento de producción | No acreditada por este recorrido de prueba |

### 10. Roadmap actualizado
F0: base y bloqueo previo de navegador superados. F1: recorrido local implementado y probado en WebGL2, con validación WebGPU abierta por entorno. F2–F10: no iniciadas. El siguiente desarrollo es multijugador autoritativo, compartiendo este movimiento y resolviendo el build JS de paquetes antes de importarlos en servidor compilado.

## Historial · Fase 0

El siguiente registro refleja lo observado al terminar la entrega anterior; sus bloqueos de navegador fueron superados durante fase 1.

### Fase 0 · base implementada, navegador pendiente en esa entrega

Fecha: 2026-12-08. No se inició FPS Core ni ninguna fase posterior.

### 1. Objetivo
Preparar arquitectura, contratos, repositorio y herramientas para construir un FPS autoritativo por fases.

### 2. Alcance
Inspección de entorno, Git inicial, monorepo de siete proyectos, shell React, arranque Colyseus sin salas, contratos tipados/validados, configuraciones de referencia, suites y documentación. No implementar gameplay.

### 3. Decisiones
pnpm 10.18.2, Node 24 y dependencias exactas verificadas por resolución. Separación motor/simulación/red. Sin DB/Redis/Zustand innecesarios. Vitest threads por restricción de procesos. ADR-001 y DECISIONS explican consecuencias y pendientes.

### 4. Archivos creados
- Raíz: README.md, AGENTS.md, package.json, pnpm-workspace.yaml, pnpm-lock.yaml, tsconfig.json, vitest.config.ts, playwright.config.ts, .gitignore, .editorconfig, .npmrc, .env.example.
- Apps: manifests y fuentes en apps/client y apps/game-server; configuración de build servidor.
- Paquetes: manifests y src/index.ts en shared, protocol, game-config y simulation.
- Pruebas: tests/unit/protocol.test.ts; tests/integration/{engine,server}.test.ts; tests/e2e/shell.spec.ts.
- Recursos/herramientas: assets/README.md y LICENSES.json, carpetas fuente/optimized, tools/inspect.mjs y README de blender, asset-pipeline y map-editor; infrastructure/docker/README.md.
- Documentación: GAME_DESIGN_DOCUMENT, ARCHITECTURE, NETWORK_ARCHITECTURE, GAMEPLAY_SYSTEMS, ASSET_PIPELINE, ART_DIRECTION, ROADMAP, TESTING, PERFORMANCE, DEPLOYMENT, DECISIONS, KNOWN_ISSUES, PROGRESS, ENVIRONMENT y adr/001-foundation.

### 5. Implementación
Entradas estrictas y nombres de invitado con Zod; tipos de snapshots/estados; contratos de mapa, equipamiento, simulación y modos; valores iniciales de movimiento/red/modos. Colyseus abre/cierra transporte real sin una sala ficticia. React informa del estado del proyecto sin botones de juego inactivos. Babylon y SDK instalados para fases posteriores.

### 6. Pruebas ejecutadas
Instalación pnpm completa y repetición congelada desde caché; tipos estrictos; 21 pruebas unitarias/integración; build de ambas apps y arranque del servidor compilado sin tsx. Intento de Playwright bloqueado por EPERM; intento de navegador integrado sin host disponible. Detalle reproducible en TESTING.

### 7. Resultados verificables
pnpm-lock.yaml fija versiones/integridades; `pnpm typecheck`, `pnpm test` y `pnpm build` reproducen las comprobaciones. La integración abre un puerto real, sin servidor externo. Vite arranca la página inicial. No existe evidencia de partida, render GPU o rendimiento objetivo todavía.

### 8. Limitaciones
Navegador E2E sin ejecutar por entorno; Blender sin localizar, sin MCP expuesto y Docker Engine sin permiso. Paquetes fuente requieren estrategia de artefacto JS antes de usarlos desde servidor compilado. Contratos de contenido se ampliarán antes de cargar archivos externos. Ver KNOWN_ISSUES.

### 9. Aceptación

| Criterio F0 | Estado |
|---|---|
| Entorno y faltantes identificados | Cumplido con límites de detección explícitos |
| GDD, arquitectura, contratos, roadmap y criterios por fase | Cumplido |
| Workspace y versiones fijadas, instalación | Cumplido |
| Tipos, pruebas unitarias/integración y build | Cumplido |
| Shell y transporte ejecutables | Arranque comprobado; revisión visual pendiente |
| Prueba de navegador | Bloqueada por entorno; no aprobada |
| Sin avance automático a fase 1 | Cumplido |

La base está preparada para iniciar FPS Core. La aceptación completa de la comprobación de navegador queda abierta; no se presenta como verificada.

### 10. Roadmap actualizado
F0: implementación base terminada, pendiente E2E por entorno. F1–F10: no iniciadas. Próxima unidad autorizable: Fase 1 completa según ROADMAP, sin adelantar red o combate.

## Prop Hunt (rama `prophuntbranch`, 2026-12-08)

Objetivo: segundo modo de juego, pedido por el usuario. Alcance, decisiones y límites en [ADR-012](adr/012-prop-hunt.md). No cambia el estado de las fases numeradas.

Pruebas: tipos estrictos; 97 pruebas unitarias/integración (6 nuevas en `tests/unit/prop-hunt.test.ts`); build de cliente y servidor; ronda manual con dos pestañas (esconderse, transformarse, encontrar, infección y victoria). `pnpm test:e2e` y las pruebas multijugador de navegador **no se ejecutaron**: este equipo no tiene instalado el navegador de Playwright. Falta jugarlo con personas en equipos distintos.

### Sala de espera y marcador (rama `lobby-sala`)

Sala con personajes y estado "listo", inicio por quien la creó, cazador al azar y marcador de participantes. Pruebas: 103 unitarias/integración; build; recorrido manual con tres pestañas (listo, iniciar, marcador y un hallazgo). `test:e2e` y `test:multiplayer` sin ejecutar; este último arranca el servidor con `LOBBY=0`.

### Puntos, rondas y podio (rama `lobby-sala`)

Configuración de la sala, puntos acumulados, varias rondas, tabla con Tab y podio con los personajes. Pruebas: 104 unitarias/integración; build; partida manual de 3 rondas con tres pestañas. `test:e2e` y `test:multiplayer` sin ejecutar.

### Menú de pausa

Esc dentro de una partida abre Pausa (seguir, opciones, salir de la partida). Los ajustes de vista salieron del menú principal y viven en Opciones, también accesible con un botón del inicio. Verificado en navegador en práctica solo; la pausa dentro de una sala se revisó solo por tipos y pruebas, y `test:e2e`/`test:multiplayer` se actualizaron pero no se ejecutaron.

### Portada y modo de juego

La portada solo ofrece "Explorar solo" y "Oficina en grupo". El modo de juego (Shooter, Prop Hunt o Práctica) se elige en el paso siguiente, no en la portada. `?map=` o `?entrada=solo|grupo` saltan la portada. Revisado en navegador; las pruebas e2e se actualizaron pero no se ejecutaron.

### Rifle OW-M4 y cambio de arma (rama `arma-m4`)

Teclas 1 y 2 (y rueda) cambian entre pistola y rifle; el rifle es automático. Pruebas: 107 unitarias/integración; build. Verificado en navegador en práctica solo: sacar el arma, ráfaga, apuntar, recarga y cambio. No probado en sala ni con dos personas. `test:e2e` y `test:multiplayer` sin ejecutar.

### Balas visibles y huecos de bala

Modelo de bala y casquillo en Blender (`tools/asset-pipeline/bala_build.py`), bala en vuelo con estela y hueco al impactar. Verificado en navegador en práctica solo (vuelo en cámara lenta y huecos en el piso); no probado en pared ni en sala con varias personas.

### Sonidos de disparo nuevos (rama `sonidos-armas`)

Disparo de la OW-2000 (0.6 s) y del OW-M4 (0.5 s), generados con IA, pasados a mono, recortados y nivelados (48 kHz, 16 bits, pico ~-1 dB). Verificado en navegador: el audio carga y suena una vez por bala (10 por segundo con el rifle). La prueba de audio ahora cubre las dos armas. Los sonidos de recarga siguen siendo un tono provisional.

### Sonidos de recarga (rama `sonidos-armas`)

Recarga de la OW-2000 (1.8 s) y del OW-M4 (2.4 s), grabadas como recarga con el arma vacía (terminan con el golpe del carro o del cerrojo). Se usan para las dos recargas, la normal y la vacía; si falta el archivo se vuelve al tono provisional. Verificado en navegador que el sonido arranca al recargar con cada arma; no se midió el tiempo exacto porque el panel iba a 2 cuadros por segundo.

