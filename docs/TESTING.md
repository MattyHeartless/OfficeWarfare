# Pruebas y evidencia

## Salas por Cloudflare Tunnel

Tipos, 91 pruebas unitarias e integración, build y 12 E2E aprobados. Las cuatro comprobaciones nuevas de origen permiten un subdominio HTTPS de trycloudflare.com y rechazan HTTP, el dominio raíz y un dominio con sufijo engañoso.

Reproducir con `pnpm dev` y `node tools/check-tunnel-connection.mjs`. La herramienta abre dos contextos independientes de Chrome, los conecta a la misma sala, comprueba movimiento recibido por el otro jugador y recarga para comprobar reconexión con la misma identidad. También exige WebSocket por /game y por el host y protocolo de la página. Para comprobar un túnel, pasar su URL HTTPS como argumento. Esta herramienta usa el diagnóstico del cliente de desarrollo. Se ejecutó contra 127.0.0.1:5173 y contra https://san-configuration-votes-fishing.trycloudflare.com. Ambas ejecuciones completaron sala compartida, movimiento y reconexión. El primer intento público encontró un error de resolución DNS en Chrome y se repitió después de comprobar que el dominio resolvía. La prueba final pública pasó.


## Cloudflare Tunnel

Tipos, 87 pruebas unitarias e integración, build y 12 E2E aprobados. Tras reiniciar Vite, se comprobó con peticiones HTTP al puerto 5173 usando las cabeceras Host siguientes.

- san-configuration-votes-fishing.trycloudflare.com devuelve 200.
- otro-tunel.trycloudflare.com devuelve 200.
- ejemplo-no-autorizado.invalid devuelve 403.

Reproducir con `curl -i -H 'Host: san-configuration-votes-fishing.trycloudflare.com' http://127.0.0.1:5173/`, sustituyendo la cabecera para cada comprobación. La URL pública HTTPS también devolvió 200 y el HTML de Office Warfare. Chrome cargó el juego desde ese túnel hasta habilitar Entrar a la oficina, con renderer WebGL2 y mapa de práctica. No hubo errores de JavaScript en esa comprobación.


## Equipamiento remoto

Resultado final aprobado con Node 24.13.0 y Chrome instalado. `pnpm typecheck`, `pnpm test` (87 pruebas), `pnpm build` y `PW_CHROME=1 PW_REUSE_SERVER=1 pnpm test:e2e` (12 pruebas). El build conserva el aviso por tamaño del motor.

La comprobación `node tools/asset-pipeline/check-character-network.mjs` usa los servicios de los puertos 5181 y 2571 descritos abajo. Ahora comprueba el agarre Arma y el clip de disparo y de recarga observados por el otro cliente. Calcula la dirección desde Hammer hasta Muzzle y exige un producto escalar superior a 0.97 con la mirada oficial al apuntar hacia arriba y hacia abajo, incluyendo una comprobación agachado. Comprueba también conservación del aspecto e identidad al recargar.

La captura `docs/evidence/remote-equipment/remote-pistol.png` se genera tras mover y orientar al observador mediante entradas. La prueba se realizó con dos contextos independientes de Chrome en un equipo. No acredita rendimiento de ocho equipos. La representación de manos recargando y del cuerpo eliminado queda pendiente por falta de clips en el paquete.


## Personajes en sala

Tipos, 87 pruebas unitarias e integración, ambos builds y 12 E2E aprobados. Las pruebas de protocolo incluyen apariencia válida, aspecto predeterminado y rechazo de identificadores y colores inválidos. Se actualizaron las entradas de prueba al protocolo 4.

Comprobación adicional en Chrome con dos contextos independientes, WebSocket real y servidor local. Se verificaron cabezas distintas, materiales con colores distintos, transición a Caminar y Agachado_Idle observada por el otro cliente y conservación de identidad y apariencia tras recargar y reconectar.

Para reproducir, abrir dos terminales desde la raíz y ejecutar respectivamente:

```sh
PORT=2571 HOST=127.0.0.1 CLIENT_ORIGINS=http://127.0.0.1:5181 pnpm --filter @office/game-server dev
```

```sh
VITE_GAME_SERVER_URL=ws://127.0.0.1:2571 pnpm --filter @office/client dev --host 127.0.0.1 --port 5181 --bypass-lock
```

Con ambos servicios disponibles, ejecutar `node tools/asset-pipeline/check-character-network.mjs`. La suite general se ejecutó con `PW_CHROME=1 PW_REUSE_SERVER=1 pnpm test:e2e` sobre el cliente de desarrollo del puerto 5173. La prueba de reconexión requirió esperar a que el cliente terminara de cargar su diagnóstico después de recargar.


## Creador de personaje · editor local

- `pnpm typecheck`, `pnpm test` (83 unitarias e integración) y `pnpm build` (cliente y servidor) aprobados.
- Suite final con Chrome instalado: **12 de 12 E2E aprobadas**. La prueba de audio espera que la simulación registre el botón suelto antes de pausar y que el navegador vuelva a capturar el mouse antes del segundo disparo. Un intento anterior del paso bajo coincidió con una recarga de Vite. La suite se repitió sin editar ni compilar durante la ejecución.
- `pnpm test:e2e -- character-creator.spec.ts` cubre 19 miniaturas distintas de cabeza, cambio de pieza y color, giro, guardado y recarga, cancelar con Escape, importación desde la demo y rechazo de un identificador desconocido.
- En macOS 13 ARM64, el instalador de Playwright rechazó Chromium. Para ejecutar la misma suite con Chrome instalado, usar `PW_CHROME=1 pnpm test:e2e`. Si el cliente de este repositorio ya corre en 127.0.0.1:5173, añadir `PW_REUSE_SERVER=1` a ese comando.
- Comprobación de producción con `pnpm --filter @office/client exec vite preview --host 127.0.0.1 --port 4178`. Abrir `/?map=corporate-floor-practice&renderer=webgl2` en 1440 × 900 y `/?map=corporate-floor-practice` en 390 × 844. En ambas ventanas, abrir el editor, comprobar las miniaturas, pulsar **Al azar**, comprobar la categoría Accesorios y guardar. El GLB local respondió 200, hubo 19 imágenes distintas de cabeza y seis de accesorios, y la selección quedó en el navegador. La segunda ventana usó WebGPU. La comprobación se ejecutó en Chrome de escritorio con ambos tamaños de ventana.

## Audio de OW-2000 · entrega actual

`pnpm check`: tipos, 83 pruebas unitarias/integración y build. `pnpm test:e2e`: diez pruebas del cliente, incluida activación de AudioContext por gesto, buffer PCM real, una reproducción por disparo confirmado, veinte solicitudes limitadas a doce voces y limpieza al terminar. `pnpm test:production`: tres pruebas con recursos locales y sin diagnóstico de desarrollo.

`pnpm test:multiplayer --grep 'duelo real'` verifica audio en dos procesos de navegador: cuatro disparos oficiales se reproducen en emisor y receptor, con balance hacia el lado correcto y atenuación. Para esta entrega se ejecuta ese escenario dirigido, sin atribuirlo a una repetición completa de los cinco escenarios multijugador. Exportar con `node tools/record-phase-evidence.mjs --audio=ow-2000`. AudioContext se prueba digitalmente; no se acredita el volumen físico del equipo del usuario.

## Edificio de seis pisos · entrega actual

Resultado final: `pnpm check:all` aprobado, **98 pruebas**: 81 unitarias/integración, 9 E2E, 3 de producción y 5 escenarios multijugador, además de tipos y ambos builds. [Evidencia consolidada](evidence/office-tower/verification.json). Se conserva historia de fase 3 e incorporación de OW-2000.

Reproducir con `py tools/asset-pipeline/import_map.py` y `pnpm check:all`. No ejecutar el visor del ZIP. La incorporación añade:

- `unit/building.test.ts`: 24 apariciones libres, 570 cajas, ocho plazas, escaleras entre los seis pisos, alcance/cierre de puertas, rayos bloqueados, destinos rechazados y ascensor de PB al sexto piso.
- Integración SDK: dos clientes del edificio ven la misma puerta tras movimiento real; otra sala usa el mapa de práctica; unión por ID con mapa diferente rechazada.
- E2E: carga GLB/texturas reales, 309 mallas, 150 684 triángulos, 48 clips, movimiento y cambio al escenario anterior.
- Producción: edificio inicial con recursos locales y sin diagnóstico interno.
- Dos procesos de navegador: E abre una puerta compartida; entrada a cabina, selección de piso, viaje oficial y salida al sexto piso, con capturas y estados. No se escriben posiciones mediante herramientas de desarrollo.

Los escenarios anteriores se mantienen explícitamente en `?map=corporate-floor-practice`, para conservar las mismas colisiones, techo bajo y posiciones del duelo. La regresión de ocho contextos corresponde a ese mapa. El edificio se valida visualmente en dos navegadores; no se atribuye esa prueba a ocho clientes.

Durante el desarrollo se corrigieron tres comprobaciones: respetar el cooldown entre usos, distinguir 259 meshes glTF de 309 mallas Babylon, y separar el label del selector para su nombre accesible. Los intentos fallidos no se cuentan como aprobados. Exportar con `node tools/record-phase-evidence.mjs --map=office-tower`.

La regresión también detectó que el inspector abierto tapaba el botón de entrar tras añadir el selector: se corrigió su posición. La selección automática de motor se conserva en el mapa de práctica, como las otras regresiones originales; al abrir el edificio por defecto, el render de software no completaba los 90 ticks dentro del plazo de esa prueba. No se amplió el plazo ni se declaró rendimiento nuevo. El edificio tiene pruebas propias de carga, movimiento, producción y red con las condiciones gráficas registradas.

Revisión final: prueba nueva de cerrar una puerta y avanzar en ese mismo tick, comprobando que el cuerpo no intersecte la caja. Se cambió el orden para obtener las colisiones después de aplicar la interacción. El recorrido automatizado de navegador corrige la dirección hacia sus destinos usando eventos de mouse, en lugar de mantener un único ángulo y sobrepasar un punto cuando el render de software va lento. Se conserva el mismo alcance, colisión y tolerancia, sin escribir posiciones.

## Fase 3 · comprobaciones actuales

Resultado final: **87 pruebas aprobadas** mediante `pnpm check:all`: 73 unitarias/integración, 8 E2E, 2 de producción y 4 escenarios multijugador. Tipos y ambos builds aprobados. Evidencia consolidada: [phase-3/verification.json](evidence/phase-3/verification.json). Comprobación LAN adicional aprobada en dos contextos por http://10.10.30.28:5173/, con HTTP 200, WebSockets hacia esa IP y Pointer Lock: [lan.json](evidence/phase-3/lan.json). La sala puede incluir personas probando; el chequeo no exige que esté vacía.

Ejecutar `pnpm check:all` con 5173, 4173, 5180, 2567, 2568 y 2570 libres. Cubre tipos, unidades/integración, ambos builds, E2E, producción y multijugador. Pruebas añadidas:

- `unit/combat.test.ts`: rayos y rango, semiautomático sin repetir al faltar entradas, cadencia, paredes/objetivo cercano, estados bloqueantes, recargas con reserva limitada, vacío, muerte/reaparición, protección y dos atacantes sin doble eliminación.
- `integration/multiplayer.test.ts`: WebSockets reales, daño/munición inventados rechazados y cargador conservado al reconectar.
- `integration/weapon-asset.test.ts`: Muzzle delante de Hammer después de importar y aplicar el ancla real.
- `e2e/combat.spec.ts`: pantalla 1911×931, arma elevada, orientación, click sostenido, recarga, ADS y limpieza al pausar; capturas normal/ADS.
- `multiplayer/arena.spec.ts`: dos procesos de navegador, intenciones de mouse, cuatro impactos oficiales, eliminación, reaparición y reserva descontada al recargar. Espera a que termine la protección del jugador que acaba de entrar.

El primer intento visual se interrumpió por una recarga de desarrollo durante una edición; se repitió con código estable. La primera prueba de duelo disparó dentro de la protección del segundo jugador: el servidor rechazó correctamente el daño, y se corrigió la espera del test. Se corrigió además una escritura de caracteres de UI con codificación de Windows detectada por el build. Ninguno de esos intentos se cuenta como aprobado.

Los reportes finales se archivan mediante `node tools/record-phase-evidence.mjs --phase=3` en `docs/evidence/phase-3`. No ejecutar los exportadores históricos de otras fases para esta entrega. La sesión LAN usa `pnpm dev:lan`; comprobar desde otro equipo de la misma red, elegir grupo en ambos y verificar recursos/vida. Una petición desde este mismo PC no acredita conectividad física desde otro equipo.

## Historial · incorporación visual OW-2000
`pnpm check:all` incluye ahora **62 pruebas unitarias/integración**, **7 E2E**, **2 de producción** y **3 escenarios multijugador**: **74 pruebas**. La evidencia específica se archiva con `node tools/asset-pipeline/record-weapon-evidence.mjs` en [evidence/ow-2000](evidence/ow-2000/verification.json), sin sobrescribir el historial de fase 2.

- `tests/integration/weapon-asset.test.ts`: lee el GLB real y verifica importación Babylon, 8 meshes, 11 770 triángulos, los cuatro grupos animados y Muzzle/EjectPort. Omite materiales en NullEngine; no declara decodificación WebP en Node.
- `tests/e2e/weapon-model.spec.ts`: texturas listas, cuatro clips reproducidos con duración importada, pose final distinta de FireLast, reset exacto, modelo en primera persona y cero solicitudes HTTP externas. Captura y snapshots por clip.
- Producción: carga el mismo GLB con URL local de build, sin inspector Modelo OW-2000 ni diagnóstico global.
- Regresión de paso bajo: se detiene dentro del pasillo antes de comprobar altura/postura, evitando que la demora del control del navegador lo saque del techo durante dos lecturas distintas.
- Regresión multijugador: el modelo se carga en cada contexto, pero solo se dibuja mientras se juega o se abre su inspector. La prueba de ocho clientes no sustituye modelos por bots o recursos ficticios.

El script Python verifica estructura básica y recursos integrados; no se ejecutó Khronos Validator ni se generó un .blend. La prueba no acredita todavía daño/recarga de inventario: los clips son visuales y no se enlazaron al servidor.

## Historial · fase 2
`pnpm check:all` verifica tipos, **61 pruebas unitarias/integración en 7 archivos**, builds de ambas apps, **6 pruebas del recorrido**, **2 del build de producción** y **3 escenarios multijugador**. Total: 72 pruebas automatizadas. Reportes JSON en test-results-unit, test-results, test-results-production y test-results-multiplayer. `node tools/record-phase-evidence.mjs` archiva el resumen aprobado en [evidence/phase-2](evidence/phase-2/verification.json), conservando fase 1.

| Requisito | Evidencia ejecutable |
|---|---|
| F2-AUTHORITY / INPUT | network-core.test.ts y integration/multiplayer.test.ts: secuencias, posiciones rechazadas, cola/cuota, mensajes grandes, origen y nombres |
| F2-CLOCK | Integración: al menos 48 pasos en 2.2 s, Hz observado >27; regresión del segundo ticker de Colyseus |
| F2-COLLISION / SPAWN | Unitarias y dos navegadores: cuerpos se bloquean; nueva entrada busca punto libre aunque alguien ocupe otro spawn |
| F2-PREDICTION | Unitarias de confirmación/replay, máximo 120 pendientes, reinicio al reconectar; convergencia navegador/oficial <5 cm al frenar |
| F2-INTERPOLATION | Unidad: posición, giro corto, orden de snapshots y ausencia de extrapolación ilimitada; avatares renderizados en browser |
| F2-ROOMS / CAPACITY | SDK: ocho plazas, novena rechazada al unir por ID y sala aislada; ocho contextos gráficos con IDs únicos y siete remotos cada uno |
| F2-RECONNECT | SDK: identidad/cola y expiración con reserva de 0.6 s; browser: corte real de sockets 5 s y recarga de pestaña, conservando identidad |
| F2-LATENCY | Proxy TCP real con RTT 0/80/150/250 ms y jitter, confirmaciones/Hz/RTT medidos, sin mutar estados por una herramienta |
| F2-PRODUCTION | Cliente y servidor compilados conectan dos contextos; no hay snapshot global o panel interno en producción |

Los tres escenarios multijugador se encuentran en tests/multiplayer/arena.spec.ts. Sus servidores usan Node sobre dist/main.js, no tsx. El proxy en tests/helpers/network-proxy.ts retrasa bytes ordenados y corta sockets; no es un backend fingido. Usa puertos 2568/2570/5180 y se cierra al finalizar. Las pruebas de producción prueban también el build de Vite y su conexión a un servidor compilado en 2567.

La captura de mouse se obtuvo con clicks reales; una notificación pointerlockchange tardía se reproduce además en la prueba de controles para garantizar que no borre la primera tecla. Al perder foco sí se limpian entradas. Las mediciones capturadas se describen en PERFORMANCE. Ocho contextos en dos procesos no equivalen a ocho equipos físicos ni a una sesión humana en redes distintas.

Durante la depuración se detectaron y corrigieron: ticker doble que bajaba la frecuencia efectiva, borrado de primera tecla al recibir tarde pointerlockchange y coste de render continuo en menús con ocho clientes por software. Las pruebas finales pasaron sin omitir casos. Los logs de rechazo de mensajes, falta de gráficos y reintentos durante cortes son esperados en sus casos negativos; no se capturan excepciones vacías para aprobarlos.

No se acredita combate, lag compensation, WSS público, cuota por IP, sesiones humanas largas, perfiles p50/p95 de red o la meta gráfica de producción. WebGPU sigue pendiente por el problema de entorno ya registrado.

## Historial · fase 1
La comprobación principal es `pnpm check:all`: tipos estrictos, **42 pruebas en 5 archivos**, build de ambas apps, **6 E2E** en Chromium y **1 prueba de producción**. El bloqueo de procesos de fase 0 se superó y se descargó la revisión Chromium requerida por Playwright.

Movimiento cubierto: reposo/suelo, diagonal, orientación, retroceso/lateral, velocidades, frenado, salto sin repetición, bloqueo de doble salto, techo, paso bajo, barrido de pared delgada, deslizamiento, plataformas, límites y determinismo sin mutación. Loop a 30/60/144 Hz de render y pausa larga; selección del motor y fallos propagados.

Navegador: controles reales, toque corto de salto, mouse, zoom, agachado, paso bajo y ojo bajo techo, Esc, limpieza de foco, ajustes aplicados, fallback y error visible al faltar gráficos. La aproximación al pasillo se hace agachado para absorber la demora del control CDP sin rebasar la entrada. Producción: escena y Pointer Lock reales, pausa, sin `window.__officeDebug` ni panel interno. La prueba de foco despacha el evento blur; no acredita todas las interacciones de foco del sistema operativo.

Reportes actuales en test-results/report.json y test-results-production/report.json (ignorados por Git). `node tools/record-phase-evidence.mjs` verifica que no haya pruebas fallidas/omitidas y archiva un resumen y capturas en [evidence/phase-1](evidence/phase-1/verification.json). La evidencia pertenece al árbol de trabajo, aún sin commit.

La prueba adicional de WebGPU **no pasó**: en PowerShell, establecer `$env:PW_WEBGPU='1'` y ejecutar `pnpm test:e2e --grep selecciona` exige explícitamente WebGPU. Con flags de laboratorio obtuvo adaptador, pero requestDevice falló al cargar dxcompiler.dll (Windows 87); el juego se recuperó en WebGL2. Eliminar esa variable después de la prueba. La suite normal valida WebGL2/fallback, sin fingir que renderizó WebGPU.

Vite conserva aviso de chunk del motor de aproximadamente 1.38 MB sin comprimir (338 kB gzip), cargado de forma diferida. Capturas revisadas del menú y escena, con y sin sombras. Las métricas son de una ejecución headless local breve, no certificación de 60 FPS o de ocho jugadores.

## Reproducción
```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
pnpm test:production
pnpm test:multiplayer
```

Vitest usa threads para no requerir un subproceso por worker. La primera ejecución con forks recibió EPERM; al cambiar a threads la suite terminó correctamente. Playwright sí necesita procesos para su servidor/navegador; no se oculta su error ni se omite la prueba automáticamente.

## Historial · cobertura de fase 0

| Requisito | Archivo | Qué comprueba |
|---|---|---|
| F0-PROTO | tests/unit/protocol.test.ts | Entrada válida, claves de autoridad rechazadas, versión, secuencia, rango, NaN/Infinity, tipos y campos obligatorios; nombres con acentos y caracteres no admitidos |
| F0-ENGINE | tests/integration/engine.test.ts | Importación, creación y liberación Babylon NullEngine/Scene, sin GPU |
| F0-TRANSPORT | tests/integration/server.test.ts | Colyseus escucha en puerto local efímero, admite conexión TCP y cierra; no prueba partida ni SDK |
| F0-SHELL | tests/e2e/shell.spec.ts | Pantalla de preparación visible y sin pageerror; configurada, ejecución bloqueada |
| F0-TYPES | tsconfig.json | Tipos estrictos, opcionales exactos y accesos de índice comprobados |
| F0-BUILD | scripts build de ambas apps | Artefacto Vite y JS servidor |

## Historial · resultado al terminar fase 0 · 2026-12-08
`pnpm typecheck`: aprobado. `pnpm test`: **3 archivos, 21 pruebas aprobadas**; última ejecución 397 ms. La prueba de transporte vuelve a enlazar el mismo puerto tras cerrarlo para comprobar que queda libre. `npm run build`: cliente y servidor compilados. Vite: 16 módulos; JS de shell 219.94 kB (68.96 kB gzip), CSS 0.47 kB. No son métricas del juego final. Servidor Vite arrancó en 127.0.0.1:5173; esto no equivale a prueba de interfaz.

`pnpm install --frozen-lockfile --offline --store-dir .cache/pnpm`: aprobado usando caché local, sin cambios de resolución. `node apps/game-server/dist/main.js`: arranque real aprobado en 127.0.0.1:2567, sin tsx. El diagnóstico `pnpm inspect` funciona, pero sus subcomandos spawnSync recibieron EPERM en esta sesión; las versiones de ENVIRONMENT se obtuvieron mediante comandos directos.

Consulta HTTP local al cliente: 200, HTML con contenedor React. Se comprobó la existencia de los 15 documentos obligatorios. Esta consulta no ejecuta JavaScript ni valida la apariencia visual.

`pnpm test:e2e`: **bloqueado**, error `spawn EPERM`, sin pruebas completadas. Intento de navegador integrado: `The browser access host is unavailable`. No se acredita revisión visual, WebGPU, WebGL2 ni Pointer Lock.

## Matriz de fases posteriores
- F1: movimiento puro, diagonales, suelo, techos, esquinas y posturas; navegador con foco/Esc/Pointer Lock y fallback gráfico.
- F2: 2/4/8 participantes reales, secuencias/repeticiones, cuotas, desconexión y reconexión; perfiles 0/80/150/250 ms RTT y jitter. Conservar métricas y logs sin tokens.
- F3: cadencia, recarga/cancelación, inventario, estados incompatibles, munición, impactos, doble eliminación y spawn.
- F4/F7: ciclo completo, puntaje/tiempo, empates, abandono, resultados, revancha, equipos, rondas y espectador.
- F5/F8: glTF válido, importación Babylon, sockets, clips, clipping, LOD/materiales y liberación de recursos.
- F10: carga por sala y múltiples salas, memoria tras partidas, proxy WSS, límites, herramientas de administración ausentes en producción y recuperación de servicio.

No sustituir personas/navegadores reales con bots. Las pruebas de navegador incluirán contextos independientes y, cuando se valide compatibilidad, Chrome/Edge/Firefox; no presumir soporte WebGPU en todos. Registrar versión, GPU, entorno, configuración y commit por informe.

## Prop Hunt

`pnpm test` incluye reparto repetible, paso libre a puertas y apariciones en 25 semillas, transformación, castigo por disparar a un objeto real, infección, victoria por tiempo y sonido delator.

Prueba manual: `pnpm dev`, abrir dos ventanas en `/?map=office-tower-props`, elegir **Recorrer en grupo** en ambas. La ronda empieza 10 s después de que entra la segunda persona.

Entorno de la comprobación del 2026-12-08: macOS, Node 26.13.1 (el proyecto pide 24), navegador integrado de Claude con captura de mouse simulada. Sin ejecutar: `test:e2e`, `test:production`, `test:multiplayer`.

