# Pruebas y evidencia

## Portada de oficina · 2026-12-09

1. **Objetivo y alcance.** Rediseño solicitado: godín a la izquierda, logo y tres acciones a la derecha; selección de modos al iniciar.
2. **Decisiones.** ADR-019 y HOME_DESIGN. Fondo real del mapa con cámara aleatoria independiente del jugador; receta guardada para el personaje.
3. **Archivos e implementación.** HomeMenu, App, home-menu.css, vista de personajes, motor y GameSession; ajustes en diálogo, navegación por teclado y movimiento reducido. Logo SVG original, sin dependencias nuevas.
4. **Pruebas y resultados.** Tipos y build aprobados. 162 unitarias/integración pasan al limitar a dos trabajadores tras un timeout con navegadores concurrentes. 20 de 21 E2E iniciales pasan; el caso restante de ajustes se corrigió ocultando el menú de fondo del diálogo y pasó por separado. Recorrido dirigido de dos navegadores FFA aprobado. Repetición completa final detenida a petición del usuario; no se declara aprobada.
5. **Limitaciones.** Capturas WebGL2; WebGPU no se vuelve a validar. El acabado del fondo es el modelo actual, no la ilustración. Revisión visual automática abierta con 27 hallazgos iniciales, muchos de estructura de página comercial que no aplica al juego; se corrigieron foco de canvas y contraste, sin repetir esa revisión. El usuario solicitó terminar.
6. **Aceptación y roadmap.** Implementado y disponible en LAN, pendiente de revisión visual del usuario. No cierra los pendientes de fase 4 ni inicia otra fase.


## Recarga automática · 2026-12-09

ADR-018. Tipos, build, 162 unitarias/integración y 19 E2E aprobados antes del rediseño de portada. El usuario confirmó que funciona; no especificó equipo ni modo. Prueba SDK real del rifle sin R y navegador con ambas armas, animación, sonido y reserva. Evidencia en `evidence/auto-reload/verification.json`, `result.json` y dos capturas. Se reinició `pnpm dev:lan` con el servidor compilado actualizado. No se declara repetida la suite completa de FFA, producción ni ocho equipos.

Reproducir: `pnpm typecheck`, `pnpm test`, `pnpm build`; con cliente abierto, `$env:PW_CHROME='1'; $env:PW_REUSE_SERVER='1'; pnpm test:e2e`.

## Teclado sin Ctrl · 2026-12-09

ADR-017, protocolo 12 sin cambios. **Tipos y build aprobados; 155 unitarias/integración, 18 E2E y un recorrido de red dirigido aprobados.** El recorrido de red es el caso de dos navegadores de FFA con cambio de mapa, reconexión y marcador, ampliado con postura agachada mediante C+W confirmada por el servidor. No se repitió la suite completa FFA ni producción/multijugador para este ajuste. Continúa el aviso de tamaño del motor.

Evidencia en [`evidence/keyboard-controls/verification.json`](evidence/keyboard-controls/verification.json), captura de caminar agachado y registro de [`delivered-shortcuts.json`](evidence/keyboard-controls/delivered-shortcuts.json).

Las pruebas de navegador comprueban C+W, soltar C para levantarse, Esc para limpiar movimiento, pérdida de foco y paso bajo usando C. Los eventos DOM de Ctrl+R, Ctrl+W, Meta+1, Alt+F, F5 y Control se cancelan cuando llegan al controlador y no provocan acciones de juego. Fuera de la captura se conserva el evento normal y se puede editar Opciones. Esos eventos DOM no acreditan que un Ctrl+W nativo reservado por el navegador se bloquee: por eso Ctrl deja de ser un control y se usa C. Los requisitos oficiales y el límite están enlazados en ADR-017.

Reproducir `pnpm typecheck`, `pnpm test`, `pnpm build`; con el cliente de 5173 abierto, `$env:PW_CHROME='1'; $env:PW_REUSE_SERVER='1'; pnpm test:e2e`. Caso de red: `pnpm exec playwright test --config playwright.ffa.config.ts tests/ffa/match.spec.ts --grep 'dos navegadores'`. La herramienta auxiliar de personaje se actualizó a C y pasó `node --check`, sin repetir su comprobación completa de red.

La URL `http://10.10.30.28:5173` respondió 200 y sirve el controlador actualizado con C. No se reinició el servidor de partidas: el cambio es del cliente. Recargar las pestañas abiertas para recibir instrucciones y controles nuevos. Se conservan los demás pendientes de fase 4.

## Apariciones repartidas · 2026-12-09

ADR-016, protocolo 12 sin cambio de formato. **Tipos y build aprobados; 155 unitarias/integración, 16 E2E y 4 recorridos multicliente aprobados.** Se mantiene el aviso de tamaño del motor. Evidencia en [`evidence/distributed-spawns/verification.json`](evidence/distributed-spawns/verification.json), posiciones oficiales y de cada cliente en [`positions.json`](evidence/distributed-spawns/positions.json), más cuatro capturas.

La simulación comprueba 30 semillas de ocho jugadores por cada modo del edificio (60 salas), repartidos por los seis pisos y sin superposición con mapa, cuerpos u objetos. Comprueba 40 reapariciones por modo, misma semilla/mismo resultado, semillas diferentes, nueva ronda de Prop Hunt y entrada durante una ronda activa. También comprueba puntos bloqueados, distancia preferida y espera/reintento si no hay ningún punto libre. En esta última prueba solo se valida la víctima: el obstáculo de prueba que cubre todo el mapa puede desplazar otros cuerpos y no representa geometría real.

En navegador, dos contextos reales inician FFA en el edificio y se observan en pisos 3 y 1; otros dos inician Prop Hunt en pisos 2 y 6. Son resultados de esa semilla, no pisos fijos. Se captura cada vista y se comprueba que las posiciones se mantengan sobre su piso. Los dos recorridos anteriores de cambio de mapa/reconexión y duelo hasta diez eliminaciones también pasan.

Reproducir con `pnpm typecheck`, `pnpm test`, `pnpm build`; con cliente de desarrollo en 5173, `$env:PW_CHROME='1'; $env:PW_REUSE_SERVER='1'; pnpm test:e2e`, después `pnpm test:ffa`. Solo el reparto de red: `pnpm exec playwright test --config playwright.ffa.config.ts tests/ffa/spawns.spec.ts`.

Se reinició `pnpm dev:lan`. La comprobación separada por IP local crea una sala temporal de ocho conexiones SDK y exige que al comenzar estén repartidas por los seis pisos; sus resultados se conservan en [`lan.json`](evidence/distributed-spawns/lan.json). Esto no acredita ocho navegadores ni ocho equipos físicos. No se repitieron las suites completas de producción/multijugador ni una nueva sesión humana. Se conservan el arranque inicial del recorrido local y las posiciones del piso de práctica.

## Señales de daño · 2026-12-09

Protocolo 12, ADR-015. **Tipos y build aprobados; 145 pruebas unitarias/integración, 16 E2E y 2 recorridos FFA aprobados.** Se conserva el aviso de tamaño del motor. Evidencia y huellas de archivos en [`evidence/damage-feedback/verification.json`](evidence/damage-feedback/verification.json), con capturas de práctica, Prop Hunt y un impacto real de red.

La simulación comprueba que disparos y explosiones escriben su origen al descontar vida, que la protección evita el aviso y que reaparecer lo limpia. Las pruebas de presentación comprueban frente/derecha/espalda/izquierda, giro de la vista, intensidad, desaparición sin reiniciarse por cada snapshot, envejecimiento con la simulación detenida, impactos antiguos al reconectar y origen cercano sin dirección inventada. El protocolo rechaza daño negativo e intenciones que intenten asignar el impacto.

En navegador se preparan estados de daño expresamente para inspeccionar bordes rojos, arco y limpieza en práctica y Prop Hunt. El duelo FFA sí usa impactos reales de teclado/mouse contra el servidor: la víctima ve tanto daño como dirección y mantiene el aviso de quién la eliminó. El efecto no modifica colisiones ni combate. La opción de movimiento reducido se implementa por CSS y no se midió con una persona que use esa preferencia.

Reproducir: `pnpm typecheck`, `pnpm test`, `pnpm build`; con el cliente en 5173, `$env:PW_CHROME='1'; $env:PW_REUSE_SERVER='1'; pnpm test:e2e`, seguido de `pnpm test:ffa`. Las capturas de `tests/e2e/damage.spec.ts` son escenarios de presentación, no sesiones humanas.

Se reinició `pnpm dev:lan` y se verificó HTTP 200 y protocolo 12 por WebSocket en `http://10.10.30.28:5173`. Recargar las pestañas anteriores. No se repitieron las suites completas de producción/multijugador ni una sesión humana; permanecen los demás pendientes de fase 4. Solo se muestra el último origen horizontal, sin radar ni altura del atacante.

## Aviso de eliminación en todos los modos · 2026-12-09

Protocolo 11, ADR-014. Tipos y build de cliente/servidor aprobados; **141 pruebas unitarias/integración, 14 E2E generales y 2 recorridos FFA aprobados**. Continúa el aviso conocido por tamaño del motor. Evidencia separada de la fase anterior: [`evidence/elimination-notice/verification.json`](evidence/elimination-notice/verification.json), con capturas de FFA y Prop Hunt y huellas de los archivos verificados.

- Combate: registra quién aplica el disparo mortal, sin repetir la eliminación; conserva el dato al reaparecer.
- Granadas: registra dueño de la taza y diferencia la propia, sin conceder una eliminación de rival por daño propio.
- Prop Hunt: disparos reales de la simulación conservan el nombre del cazador al convertir a la presa; la siguiente ronda limpia el dato.
- Mensajes: el nombre sigue disponible si el atacante sale; se retira tras reaparecer y vencer los seis segundos; los mensajes del cliente no pueden inventar al atacante.
- FFA de navegador: en el duelo real hasta diez eliminaciones, la víctima ve «Ana te sacó de la junta».
- Prop Hunt de navegador: estado de eliminación de prueba, sin atribuirlo a un duelo de red; se comprueba «NOXHI te sacó de la junta» y que permanezca al liberar el mouse. Se repitió el caso esperando explícitamente a que se soltara el mouse.

Reproducción: `pnpm typecheck`, `pnpm test`, `pnpm build`; con el cliente de desarrollo abierto, `$env:PW_CHROME='1'; $env:PW_REUSE_SERVER='1'; pnpm test:e2e`, después `pnpm test:ffa`. Repetición específica: `pnpm exec playwright test tests/e2e/elimination.spec.ts --reporter=line --output=test-results-unit/elimination-browser` con las mismas variables.

Se reinició `pnpm dev:lan` con cliente y servidor compatibles. La IP `http://10.10.30.28:5173` responde 200 y una sala temporal validó el esquema de protocolo 11 por WebSocket; se cerró al terminar. Quienes tenían la página abierta deben recargarla. No se repitieron las suites completas de producción/multijugador ni una sesión humana para este ajuste. No cambia los pendientes restantes de fase 4.

## Todos contra todos · 2026-12-09

Resultados de la entrega de fase 4 (protocolo 10):

| Comprobación | Resultado |
|---|---|
| `pnpm typecheck` | Aprobado, TypeScript estricto |
| `pnpm test` | 137 aprobadas: simulación, contratos e integración real con SDK/WebSocket |
| `pnpm build` | Cliente y servidor aprobados; permanece el aviso de tamaño de fragmentos del motor |
| `pnpm test:e2e` con Chrome | 13 aprobadas |
| `pnpm test:ffa` con Chrome | 2 aprobadas con dos clientes, incluida partida real hasta diez eliminaciones |

Reportes resumidos, huellas de los archivos verificados y capturas en [`evidence/phase-4/verification.json`](evidence/phase-4/verification.json). Resultado oficial del duelo en [`limit-result.json`](evidence/phase-4/limit-result.json). Comprobación adicional del juego que sigue abierto en `localhost:5173`: HTTP 200 y creación de una sala temporal mediante `/game`, protocolo 10 y ajustes iniciales de 5 minutos / 25 eliminaciones; la sala temporal se abandonó al terminar.

Reproducción en PowerShell, con `pnpm dev` abierto en otra terminal para reutilizar el cliente de 5173:

```powershell
pnpm typecheck
pnpm test
pnpm build
$env:PW_CHROME='1'
$env:PW_REUSE_SERVER='1'
pnpm test:e2e
pnpm test:ffa
```

`test:ffa` arranca un servidor compilado en 2569 y otro cliente en 5181, permite ese origen y los cierra al finalizar. Usa `--bypass-lock` para mantener abierto el juego de desarrollo de 5173. No depende de la partida del usuario. Sus dos casos comprueban:

1. Dos contextos separados entran a la misma sala; solo quien administra puede configurar; los cambios rápidos de mapa, tiempo y límite se conservan; se carga otro mapa manteniendo sala e identidad. Se interrumpe la cuenta con una recarga retenida, se espera la reconexión y se continúa. Se abre el marcador con Tab, se recarga durante la partida, se sale y se vuelve a la misma sala desde los resultados. Capturas de sala a 1440 y 390 px.
2. Una partida en el piso de prueba llega a diez eliminaciones con teclado y mouse reales, rifle, recargas y reapariciones oficiales. Ambos clientes reciben el mismo ganador y motivo de cierre. No se asigna puntuación ni daño desde una herramienta de pruebas.

La simulación prueba además cierre por tiempo, empate, ataque que coincide con el vencimiento, resultado inmutable, rechazo de carga de otro mapa/revisión, carga incompleta, falta de participantes, administrador, limpieza del escenario e inventario y nueva partida. La integración SDK comprueba cambio de mapa con la misma sala, rechazo de entrada tardía y reconexión durante la partida.

Se corrigieron durante la verificación dos defectos de esta entrega: cambios rápidos que enviaban una copia anterior de otros ajustes y creaciones simultáneas de escena al restaurar otro mapa. También se actualizaron dos pruebas anteriores: el recorrido para elegir práctica después de volver a la portada y la duración del sonido de pistola ya existente (0.6 s, antes esperaba el recurso antiguo de 0.32 s). Los intentos fallidos anteriores no cuentan como aprobados; los reportes y capturas conservados corresponden a ejecuciones finales.

Límites: no se repitieron `test:production` ni `test:multiplayer` completos; no se acredita este ciclo con ocho navegadores, una sesión humana o equipos físicos distintos. El vencimiento del tiempo se verifica en simulación; no se esperó una partida de varios minutos en navegador hasta ese final. Se observó que R puede descartarse durante el intervalo entre disparos, comportamiento de combate anterior conservado y registrado como GAME-03. No se declara cerrada la fase 4.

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

`pnpm test` incluye reparto repetible, paso libre a puertas y apariciones en 25 semillas, transformación, disparo a un objeto real sin castigo, infección, victoria por tiempo y sonido delator.

Prueba manual: `pnpm dev`, abrir dos ventanas en `/?map=office-tower-props`, elegir **Oficina en grupo** en ambas. La ronda empieza 10 s después de que entra la segunda persona.

Entorno de la comprobación del 2026-12-08: macOS, Node 26.13.1 (el proyecto pide 24), navegador integrado de Claude con captura de mouse simulada. Sin ejecutar: `test:e2e`, `test:production`, `test:multiplayer`.


## Chat de la sala de espera (2026-12-10, protocolo 24)

- `tests/integration/chat.test.ts` (3 pruebas): limpieza del texto, límite de mensajes (ráfaga de 4 y luego uno cada 0.8 s), reparto a toda la sala con el nombre que pone el servidor, rechazo de mensajes largos, vacíos o con campos de más, y que durante la partida el chat se ignora.
- `pnpm typecheck` y `vitest run` (221 pruebas) pasan. No se corrieron las pruebas de navegador (`test:e2e` y demás), que siguen desactualizadas (ver `docs/RELEVO.md`).
- Comprobado a mano con la versión compilada (`pnpm host`) en el navegador del panel: un jugador escribe, otro conectado por script contesta, ambos mensajes salen en el panel y el HTML se muestra como texto. No se probó con personas en computadoras distintas ni en pantalla de celular.

## Lista de salas (2026-12-10)

- `tests/integration/rooms.test.ts` (2 pruebas): forma de lo que publica una sala y cuándo se puede entrar (llena, bloqueada, ya empezada, Prop Hunt en marcha); lista con nombres, entrar a una sala elegida, rechazo de nombres con símbolos y sala marcada como no disponible al empezar.
- `pnpm typecheck` y `vitest run` (223 pruebas) pasan. No se corrieron las pruebas de navegador, desactualizadas desde antes.
- Comprobado a mano con la versión compilada (`pnpm host`): una sala creada por otra conexión aparece en la lista, "Unirse" entra a esa y no a otra, salir devuelve al menú y "Crear sala" abre una sala nueva aparte con el nombre limpio. No se probó llenar una sala hasta 8 ni con personas en computadoras distintas.

## Compresión de envíos (2026-12-10, protocolo 29)

Cómo repetirla (no toca el juego en marcha; usa otro puerto y una base de datos de prueba):

```bash
node tools/build-server.mjs
node_modules/.bin/tsx tools/load-test.ts local 8,16,30 60 resultado.json
```

Jugadores automáticos en Todos contra todos (edificio) que caminan, giran, disparan y recargan; 60 s por tamaño, bytes contados en el cable, todo en la misma Mac (M1 Pro).

| Jugadores | Bajada por jugador | Total de la sala | GB por hora | Procesador del servidor |
|---|---|---|---|---|
| 8 | 135 → 9.9 KB/s | 8.7 → 0.63 Mbit/s | 3.9 → 0.28 | 17.7 → 18 % |
| 16 | 256 → 22 KB/s | 33 → 2.9 Mbit/s | 14.8 → 1.3 | 22 → 25 % |
| 30 | 472 → 40 KB/s | 113 → 9.6 Mbit/s | 51 → 4.3 | 23 → 30 % |

Sin cambio: 15 envíos y 29 órdenes por segundo, 30 pasos por segundo, ping local de 1 a 2 ms (p95 hasta 14 ms) y sin cortes de más de 100 ms con compresión. Comprobado que la compresión también se negocia a través de `vite preview` (puerto 5173). **Sin comprobar:** con personas reales. `typecheck` y 252 pruebas pasan.

**Por la dirección pública, antes y después** (`tools/load-test.ts https://officewarfare.foodiesmx.com 8,16 90`, túnel encendido, una corrida de cada una, una tras otra; los datos solo se cuentan en macOS):

| | 8 sin | 8 con | 16 sin | 16 con |
|---|---|---|---|---|
| Por jugador | 143 KB/s | 11 KB/s | 275 KB/s | 24 KB/s |
| Subida de la sala | 9.1 Mbit/s | 0.71 | 35 | 3.1 |
| Ping normal / p95 / máx. (ms) | 32 / 67 / 367 | 32 / 50 / 115 | 58 / 208 / 760 | 32 / 49 / 741 |
| Esperas de más de 100 ms | 200 de 10 832 | 102 de 10 840 | 1 529 de 21 641 | 207 de 21 635 |

Los jugadores automáticos estaban en la misma Mac, así que su descarga pasa por el mismo internet de la casa y exagera la carga frente a una partida real.


## Suavizado del movimiento de los demás (2026-12-10)

Simulación de alguien corriendo a 5 m/s, 15 envíos por segundo y 60 cuadros, con atrasos inventados (no es una partida real). "Quieto" = cuadros en que casi no avanza; "brinco" = avanza más del doble.

| Conexión | Quieto antes → ahora | Brincos antes → ahora | Atraso con que se ve (ms) |
|---|---|---|---|
| Buena | 0 → 0 % | 0 → 0 | 144 → 140 |
| Normal (a veces 40 a 90 ms tarde) | 2.2 → 0 % | 137 → 0 | 149 → 160 |
| Mala (a menudo 60 a 200 ms) | 16.9 → 0 % | 478 → 0 | 171 → 235 |
| Cortes de 0.3 s | 7.4 → 3.0 % | 64 → 35 | 158 → 200 |

Dos pruebas nuevas en `tests/unit/network-core.test.ts`.


## Bots en «Corre por tu nómina» (2026-12-18)

- `pnpm typecheck` sin errores.
- `npx vitest run tests/unit/bots.test.ts tests/integration/bots.test.ts tests/unit/payroll.test.ts tests/unit/room-size.test.ts tests/unit/protocol.test.ts tests/unit/network-core.test.ts tests/integration/ffa.test.ts tests/integration/kick.test.ts tests/integration/rooms.test.ts`: 69 aprobadas.
- Una partida completa con 50 bots y una persona quieta (4 rondas, unos 19 000 pasos): un paso de simulación con 51 jugadores tarda 2.27 ms de mediana y 4.79 ms en el peor 1 %, de 33 ms disponibles.
- Snapshot con 50 bots: 54 KB en JSON sin comprimir (1.4 KB con ningún bot); validarlo en el cliente toma 0.35 ms.
- En el navegador de la herramienta (panel oculto, sin GPU real): la sala con 50 bots muestra «1/8 personas · 50 bots», se inicia con una sola persona y la partida corre con la conexión estable. Antes de limitar los personajes nuevos por cuadro, esa misma prueba cortaba la conexión.
- **No corrido:** la suite completa, `pnpm test:e2e` ni las pruebas de rendimiento con varias personas por el túnel.
- 2026-12-18, optimización del cliente con muchos jugadores: `pnpm typecheck` sin errores y una partida de 50 bots en el navegador de la herramienta con la conexión estable (ronda 1, 45 siguen en pie a los 25 s). **FPS sin medir.**
- 2026-12-18, tope bajado a 15 bots: pruebas de `bots` y relacionadas, ver el resultado más abajo.

## Empujar en «Corre por tu nómina» (2026-12-18)

- `pnpm typecheck` sin errores. `npx vitest run` de `tests/unit/push.test.ts` (9, nuevas), `payroll`, `bots`, `protocol`, `room-size`, `network-core` y de integración `bots`, `ffa`, `kick`: 85 aprobadas.
- Cubierto: quién queda al alcance, nunca hacia delante, stamina y agotamiento, espera de quien empuja, protección de quien recibe, eliminación del empujado cuando Omino-Pal vigila (y quien empuja se salva), sin empujar entre rondas y que los bots no empujan.
- **Sin probar:** el aviso en pantalla y la sensación con dos personas reales; `pnpm test:e2e`.

## Objetos que explotan en «Corre por tu nómina» (2026-12-18)

- `pnpm typecheck` sin errores. `npx vitest run` de `blast` (9, nuevas), `push`, `payroll`, `bots`, `protocol`, `room-size`, `network-core` y de integración `bots`, `ffa`, `kick`: 94 aprobadas.
- Cubierto: sorteo (cantidad, excluidos, misma semilla), explosión por cercanía y una sola vez, sin efecto de lejos, camina solo aunque se quede quieto o corra, mismo resultado para servidor y cliente, respiro posterior, eliminación bajo vigilancia y bots aturdidos.
- **Sin probar:** el aspecto del fuego, el sonido y la sensación con la red real; `pnpm test:e2e`.

### Obstáculos móviles de nómina (18 de diciembre)
- `npx vitest run tests/unit/obstaculos.test.ts` → 14 pruebas: datos por cuadro, golpe de cada forma (bola, barras, cilindro, caja), colocación girada, bola gigante que repite (ida y vuelta, velocidad al azar), cajas fijas del archivero y golpe en el servidor (empujón hacia atrás, aturdimiento de 2.5 s, aviso en `hits`, nada antes de la salida).
- Junto con las demás pruebas relacionadas (blast, push, payroll, bots, protocol, room-size, network-core, integration bots/ffa/kick): 11 archivos, 103 pruebas aprobadas. `pnpm typecheck` limpio. No se corrió la suite completa ni e2e.

### OW-50 (18 de diciembre)
- `pnpm typecheck` limpio. `npx vitest run tests/unit tests/integration/weapon-asset.test.ts tests/integration/shop.test.ts tests/integration/progreso.test.ts`: GLB del OW-50 con sus clips y sockets, sonido de disparo (límite de 3.2 s para este arma) y tienda; `tests/unit/ffa.test.ts` actualizado por los bots. No se corrió e2e.

### Vecindario (18 de diciembre)
- `tests/unit/vecindario.test.ts` (5): registrado y elegible en Todos contra todos, datos completos (2233 cajas, 65 puertas, 88 cristales, 26 apariciones), apariciones libres, caminar sin atravesar el piso, puertas cerradas como pared. Con `tests/unit` completo y `ffa`/`balneario` de integración: 41 archivos, 290 pruebas aprobadas; `pnpm typecheck` limpio. No se corrió e2e ni se midió el rendimiento.

### Vecindario: elevador, cristales y recorrido (21 de diciembre)
- `tsc --noEmit` limpio y `vitest run`: 55 archivos, 342 pruebas aprobadas (nuevas: subir a pie hasta el helipuerto, elevador hasta la azotea, cristal que se rompe).
- En el navegador integrado (práctica): helipuerto, elevador de planta baja a azotea, un interior y un cristal roto de un disparo.
- **No corrido:** `pnpm test:e2e`, dos personas en línea ni rendimiento (en el navegador integrado los cuadros por segundo variaron de 6 a 34 y no sirven como medida).

### Helicóptero del Vecindario (21 de diciembre)
- `vitest run`: pruebas nuevas de subir, despegar, avanzar, aterrizar, bajar y dañar con las metralletas.
- En el navegador integrado (práctica): letrero «Presiona E», controles, vuelo, disparo, escaleras y elevador. No se probó el sonido ni dos personas en línea.
- En el navegador integrado (práctica): inclinación, salto desde unos 11 m (vida 100 → 45) y el aparato cae al helipuerto y se apaga. 353 pruebas en verde.
- Explosión del helicóptero: pruebas unitarias (daño cercano, aterrizaje normal sin explotar, reaparición) y vista en el navegador integrado. Sin escuchar el sonido ni probar en línea.
- Edificio de oficinas en el Vecindario: prueba que camina desde la calle hasta el helipuerto; vistos fachada, entrada, elevador y azotea en el navegador integrado. Rendimiento sin medir.

### Bazooka (22 de diciembre)
- `tsc --noEmit`, `vitest run` (360 en verde, `tests/unit/bazooka.test.ts`: vuelo y recarga, dos directos al helicóptero, recoger y perder al morir) y build de cliente y servidor.
- Navegador integrado (práctica, Vecindario): en primera persona, disparo y recarga sin errores en consola. Sin escuchar los sonidos, sin probar en línea, sin ver las armas tiradas en el piso ni correr `pnpm test:e2e`.

### Cajas de golpe (22 de diciembre)
- `tests/unit/hitbox.test.ts` (cabeza, torso, costados, agachado, fuselaje inclinado, cajas atravesables) y todas las pruebas en verde. Comparación en Blender de lo visible contra las cajas en los tres mapas. Sin probar en línea.

## Llave del helicóptero (2026-12-22)

`tests/unit/heli-key.test.ts`; suite completa: 371 de 371 y `tsc` sin errores. En práctica (Vecindario) se vio la llave, el aviso sin llave y el aviso con llave. Sin probar en línea ni con `test:e2e`.
