# Rendimiento

## Edificio aportado

150 684 triángulos totales, 56 materiales, siete imágenes integradas y GLB de 7.15 MB. Se activa el piso actual y sus vecinos (como máximo tres), cabina y azotea cuando corresponde. Colisiones fijas y dinámicas están separadas del render. Los sonidos usan seis reproductores reutilizados. Solo avatares remotos proyectan sombras dinámicas; no se recalculan sombras de todos los muebles del edificio.

Las pruebas registran FPS, frame time, draw calls y simulación reales, sin afirmar 60 FPS. Los primeros frames en Chromium con render de software fueron lentos por carga y shaders PBR; falta medir GPU objetivo, memoria y ocho clientes con este edificio. La prueba de ocho contextos sigue en Corporate Floor y no acredita esa carga visual nueva. No se aplicó todavía batching por piso, LOD o compresión KTX2; quedan como optimización medida, no como funciones implementadas.

## Fase 3

Se repite la regresión con ocho contextos gráficos y el GLB real cargado. Los impactos usan doce esferas reutilizadas; el destello reutiliza una malla en la escena de equipamiento. No se crean objetos gráficos nuevos por disparo. El HUD se publica al cambiar valores y las entidades siguen fuera de React. La evidencia de fase 3 incluye latencia/jitter, duelo y capturas de 1911×931; estas últimas usan render de software de prueba y no acreditan 60 FPS en hardware objetivo.

## Incorporación OW-2000
Recurso de 1.99 MB, 11 770 triángulos y tres imágenes WebP integradas. El monitor suma geometría activa del mundo y de la escena de equipamiento cuando esta se dibuja. Su material PBR añade coste; no se acredita una nueva meta de FPS por esta incorporación.

La revisión con ocho contextos detectó trabajo innecesario al renderizar equipamiento detrás de los menús. Se limita su pase a juego con mouse capturado o inspector visual abierto. Los menús mantienen fondo a 15 FPS y la simulación/red continúa activa. El arma permanece cargada y se utiliza la misma geometría real en todos los contextos, sin sustituirla en tests. Revalidar presupuesto de memoria y resolución de texturas al añadir manos, más armas y representaciones remotas.

Objetivo, todavía no acreditado: 60 FPS (16.67 ms por frame) en escritorio de gama media con ocho jugadores. Falta identificar CPU/GPU/RAM/navegador/resolución del equipo de referencia. La evidencia actual incluye ocho clientes; la medición individual de fase 1 se conserva como historial.

## Medición observada · fase 2
Ahora hay ocho clientes gráficos independientes en dos procesos Chromium, con siete avatares remotos por contexto. Fuente: [evidencia de fase 2](evidence/phase-2/verification.json). Viewports 800×720, escala 50% (400×360), sombras desactivadas, render por software. El menú se limita intencionalmente a 15 dibujos/s; se observaron ~12.9–13.1 FPS de fondo. Ese número no representa el render durante juego con mouse capturado, que no tiene ese tope.

Con ocho personas: frecuencia del servidor observada 29.04 Hz, último paso 0.319 ms. Son muestras, no percentiles o ensayo de carga prolongado. Cada cliente mostró ocho identidades únicas en la misma sala y siete avatares. La primera prueba sin reducción de render en menú saturó el entorno y se interrumpió; la prueba final pasó con los ocho clientes, sin bots.

| RTT configurado | RTT observado (una muestra) | Hz del servidor | Entradas pendientes | Distancia de corrección al estabilizar |
|---|---|---|---|---|
| 0 ms | 1.9 ms | 29.93 | 2 | 0 m |
| 80 ms, jitter | 129.4 ms | 29.11 | 6 | 0 m |
| 150 ms, jitter | 153.2 ms | 30.53 | 7 | 0 m |
| 250 ms, jitter | 271.4 ms | 29.60 | 10 | 0 m |

El RTT observado incluye proxy, servidor y despacho del navegador; no debe igualar exactamente la demora configurada. El jitter de prueba varía hasta ±15 ms por dirección conservando orden de bytes. Se verificó convergencia de posición local/oficial menor a 5 cm al soltar controles. No se midieron percentiles de red o una partida larga.

El HUD contabiliza tamaño JSON de entradas/snapshots, **estimación de carga de aplicación**, no ancho de banda real de WebSocket/MsgPack. El proxy registra bytes TCP agregados reales, incluyendo HTTP de reserva y framing; están en eight-players.json. No confundir ambos valores ni extrapolar a producción.

Build actual aproximado: menú 231.5 kB (72.7 kB gzip), sesión/motor/SDK 1.65 MB (421.9 kB gzip), WebGPU diferido 305.4 kB (77.8 kB gzip). Servidor bundle JS 757.3 kB, sin Babylon/React, con dependencias Colyseus externas. El aviso de chunk grande sigue abierto.

## Historial · medición de fase 1
Fuente: [evidencia JSON](evidence/phase-1/verification.json), muestra `renderer.json`. Chromium headless 159.0.8154.6, Windows, WebGL2 a 1440×900, DPR 1, sombras activas. Adaptador declarado: ANGLE/Vulkan **SwiftShader**, render por software. No representa una GPU de escritorio de gama media.

| Medida | Muestra observada |
|---|---|
| FPS de la ventana reciente | 20.08 |
| Tiempo medio de frame | 49.81 ms |
| Frame p95 | 61 ms |
| Draw calls del último frame | 28 |
| Triángulos activos | 4 224 |
| Mallas activas | 28 |
| Último paso de movimiento | ~0.10 ms, sujeto a resolución del reloj |

Es una muestra breve tras unos segundos de práctica, no la metodología de tres sesiones de cinco minutos definida más abajo. No se declara alcanzada la meta de 60 FPS. El panel usa duración real entre frames, percentil de una ventana de hasta 180 frames, instrumentación Babylon y tiempo del último paso puro. Las medidas cambian al recorrer el mapa.

Geometría estática fusionada por material; sombras generadas una vez porque solo se mueve la cámara. Suelo/alfombra/techo reciben sombras sin proyectarlas, evitando artefactos de autosombra en superficies cercanas. Revisar al incorporar cuerpos móviles en fase 2. El escalado de render y desactivación de sombras actúan de verdad y están probados.

Build observado: menú ~228 kB (71.6 kB gzip), chunk de sesión/motor ~1.38 MB (338 kB gzip), WebGPU diferido ~305 kB (77.8 kB gzip), más shaders/cargadores diferidos. Vite emite aviso de chunk grande; no se elevó el umbral para ocultarlo. Revisar el peso y recursos realmente solicitados antes de producción.

## Medición requerida
Fase 1 ya recoge FPS, media/p95 de frame, resolución, draw calls, triángulos, mallas, tick procesado y tiempo del paso. Faltan perfiles largos, p50/p99 agregados y memoria. Desde fase 2: latencia, Hz efectivos, bytes entrantes/salientes y correcciones. Mostrar diagnóstico interno solo con build de desarrollo; HUD público permite FPS y futura latencia sin controles de administración. No mostrar latencia inventada durante práctica sin red.

Escena reproducible: Corporate Floor, ruta fija de cámara, 8 participantes, 5 minutos tras 30 s de carga; repetir tres veces por perfil y registrar equipo, versión, calidad, tamaño de render, fecha y commit. Medir CPU/GPU por separado y carga inicial, picos de basura y cambio de mapa. No declarar 60 FPS usando promedio que oculte pausas largas.

## Escalones gráficos previstos
Low: resolución reducida, sin sombras dinámicas ni postproceso costoso, partículas limitadas. Medium: resolución nativa con sombras limitadas. High: sombras y partículas ampliadas. Ultra: mayor distancia/calidad sin cambiar reglas o visibilidad competitiva. Valores exactos se fijan con perfiles; todos los ajustes deben modificar el render real.

## Técnicas por necesidad
Compartir materiales y usar instancias/thin instances en muebles; frustum culling; LOD en personajes y decoración; atlas; carga por manifiesto. Añadir occlusion culling solo si reduce tiempo neto. Pools acotados para partículas, casquillos y marcas; liberar meshes/materiales/audio al salir. Decoración local sin red. KTX2/Basis y compresión de geometría solo tras medir tamaño y decodificación.

## Presupuestos iniciales
Servidor: tick p95 <33.3 ms a 30 Hz, sin backlog creciente. Cliente: 16.67 ms como meta de frame. Snapshots 15 Hz y 8 jugadores como referencia. Límites de memoria, draw calls, descarga y bytes/s pendientes de medición, no inventar resultados.
