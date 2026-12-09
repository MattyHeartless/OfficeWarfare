# Roadmap y criterios de aceptación

Portada rediseñada por solicitud del usuario; ADR-019. Presentación y navegación del juego existente, sin cambiar el alcance de fases.

## Actualización · 2026-12-09

Recarga automática del arma activa cuando el cargador queda vacío y hay reserva. ADR-018: resolución en simulación compartida, con tiempos y comportamiento de ambos modos existentes. Se conserva protocolo 12.

Controles compartidos: mantener C sustituye Ctrl para agacharse y se cancelan atajos recibidos durante el juego. ADR-017 documenta los límites de los atajos reservados del navegador, sin ampliar infraestructura ni cambiar protocolo 12.

Apariciones del edificio repartidas entre los puntos establecidos de sus seis pisos en FFA y Prop Hunt. ADR-016; selección con semilla, colisión y distancia preferida. Se conserva protocolo 12 y el alcance de las fases.

Señales de daño compartidas: bordes rojos e indicador de origen confirmados por servidor. ADR-015, protocolo 12. Se conservan los avisos de eliminación y los pendientes restantes de fase 4.

Ajuste posterior solicitado para ambos modos: aviso de eliminación «NOXHI te sacó de la junta», con nombre confirmado por el servidor. ADR-014, protocolo 11. No cambia los criterios restantes de cierre de fase 4.

Fase 4 iniciada por solicitud expresa: ciclo de Todos contra todos con configuración en sala, dos mapas, carga confirmada, cuenta, final por tiempo o eliminaciones, empate, marcador, resultados y vuelta a la espera. ADR-013 recoge las decisiones. Los apartados históricos que dicen «fase 4 no iniciada» describen el estado anterior. La fase no se considera cerrada sin una sesión humana y la comprobación del ciclo con ocho clientes; resultados automatizados y límites actuales en PROGRESS y TESTING. No se inicia la fase 5.

Incorporación adicional solicitada tras fase 3: edificio GLB de seis pisos con puertas, escaleras y ascensor oficiales. ADR-006 y PROGRESS documentan integración y límites; se conserva el prototipo. Esta incorporación no completa FFA, pipeline Blender ni fases de pulido/expansión.

Se avanza por entregas verificables. No hay estimaciones de calendario sin medición de la primera iteración. Cada fase actualiza PROGRESS con objetivo, alcance, decisiones, archivos, implementación, pruebas, resultados, límites y aceptación. F0: base verificada. F1: FPS local probado en WebGL2, render WebGPU pendiente por entorno. F2: salas, autoridad, predicción/interpolación y reconexión implementadas, con evidencia automatizada de 2/8 clientes y perfiles de latencia. F3: combate libre con OW-2000 verificado; 87 pruebas y acceso LAN. F4–F10: no iniciadas.

| Fase | Objetivo y alcance | Depende de | Criterios para cerrar | Evidencia |
|---|---|---|---|---|
| 0 | Entorno, arquitectura, contratos, workspace y pruebas | Carpeta inicial | Instalación reproducible, tipos, unitarias e integración pasan; build cliente/servidor; smoke de navegador o bloqueo explícito; docs y límites registrados | Lockfile, TESTING, ENVIRONMENT, PROGRESS |
| 1 | FPS Core: motor, cámara, entrada, movimiento y colisión | 0 | Caminar/correr/agacharse/saltar, diagonales correctas, no atravesar paredes/techos, Pointer Lock/Esc/foco correctos; WebGPU y fallback WebGL2 probados; diagnóstico real | Pruebas puras + navegador; vídeo/capturas y métricas |
| 2 | Red: sala autoritativa y movimiento compartido | 1 | 2 y 8 navegadores reales se ven y colisionan; entradas inválidas/duplicadas limitadas; predicción, corrección e interpolación; desconexión/reconexión sin duplicar jugador | Integración Colyseus, sesiones reales y matriz de latencia |
| 3 | Un arma y ciclo de combate | 2 | Munición, cadencia, ADS, recarga, impacto, salud, eliminación y aparición resueltos por servidor; cliente manipulado no concede daño/puntos | Unitarias de estados e inventario y duelo real |
| 4 | Primera partida completa FFA | 3 | Invitados 2–8 completan Corporate Floor prototipo; espera, cuenta, reloj, puntos, marcador, resultados, revancha/lobby; salida no bloquea sala | E2E multicliente y acta de sesión humana |
| 5 | Pipeline y recurso humanoide base | 4 | Script Blender headless repetible; .blend/GLB/metadatos/licencias; brazos y cuerpo remoto; clips in-place y mobiliario; importación Babylon comprobada | Validación glTF y pruebas visuales de rig/sockets |
| 6 | Arsenal y lanzables | 5 | Seis categorías; estados completos; 3 granadas con inventario, trayectoria, rebote y efectos sincronizados; loadout funcional; efectos/audio propios | Pruebas por definición y escenarios de red |
| 7 | Equipos, rondas y salas | 6 | 3v3 hasta cinco rondas, sin respawn intermedio, espectador; TDM hasta puntos/tiempo; sala privada por código, lista pública y listo/inicio | Pruebas de transiciones, equipos, abandono y sesiones reales |
| 8 | Corporate Floor definitivo y presentación | 7 | Arte sin apariencia de maqueta; variantes, animación, ambiente, iluminación, audio espacial y ajustes funcionales; presupuestos medidos | Capturas, revisión visual y perfiles GPU/CPU |
| 9 | Expansión posterior | 8 | IT Department y Executive Tower con rutas/spawns validados; bots de servidor con mismas reglas y dificultad; personalización por datos | Pruebas de mapas, bots y sesiones humanas separadas |
| 10 | Preparación de producción | 9 | Docker/Coolify reproducibles, HTTPS/WSS, límites y permisos comprobados; ocho clientes y carga de salas, observabilidad y recuperación; 60 FPS en equipo objetivo documentado | Informes de carga/seguridad/rendimiento y ensayo de despliegue |

## Orden interno de la fase 1
1. Crear adaptador RenderEngine con WebGPU y caída comprobada a WebGL2; mensaje útil si ambos fallan.
2. Implementar paso puro de movimiento y geometría de colisión compartida; unitarias antes de conectarlo al canvas.
3. Añadir InputManager, cámara, Pointer Lock y limpieza al perder foco.
4. Arena de prueba con paredes, esquinas, techo bajo y puntos de aparición.
5. Añadir FPS/frame time reales y ajustes mínimos con comportamiento funcional.
6. Verificar controles y rendimiento inicial en navegador; actualizar aceptación sin iniciar fase 2 automáticamente.

## Decisiones aún abiertas
Equipo de referencia para FPS; duración de calentamiento/reaparición; empates; malla y rig definitivo; escalones y perfiles largos de red/carga. FOV/sensibilidad y empaquetado JS ya se resolvieron. No introducir contenido cosmético para retrasar combate.

## Entrega completada · fase 3
Un arma ficticia configurable, máquina de estados, equipamiento de primera persona provisional, munición/recarga/ADS, rayos e impactos virtuales, salud, eliminación/reaparición y autoridad del servidor. Conservar predicción visual sin aceptar daño o impactos del cliente. Probar duelo real de navegadores, cadencia, inventario y doble eliminación. No adelantar arsenal completo o modos de fases 4–7.

Recurso inicial elegido por el usuario: **OW-2000**, ya importado en primera persona con texturas y cuatro clips verificados. Fase 3 ya conecta disparos, inventario, salud y reapariciones al servidor; PROGRESS y evidencia/phase-3 documentan la aceptación y sus límites. Tampoco adelanta el pipeline Blender completo de fase 5.

## Incorporación solicitada · editor local de personaje

El menú ya permite configurar y guardar el aspecto en el navegador con el modelo aportado. El servidor valida y comparte el aspecto al entrar a una sala. Los clientes representan los modelos y animan reposo, caminar, correr, agacharse y salto desde el estado oficial. La fase 4 permanece pendiente y la fase 5 conserva sus criterios completos.

## Equipamiento remoto

Los personajes sostienen la OW-2000, siguen la mirada con el torso y mezclan las animaciones de las piernas. El mecanismo y el destello responden a los contadores de disparo y recarga oficiales. Se conserva como trabajo pendiente el clip de recarga de manos y el de eliminación, ausentes del paquete.

## Siguiente fase pendiente
Fase 4: una partida FFA completa con espera, cuenta, tiempo, victoria, marcador, resultados y revancha. No iniciada en esta entrega.

Corrección de desarrollo solicitada. Vite permite cargar el cliente mediante los subdominios de Cloudflare Tunnel. Detalles de ejecución y límites en DEPLOYMENT y TESTING.

La conexión de salas de desarrollo también usa el túnel mediante /game, con reenvío HTTP y WebSocket al servidor local. Fase 4 permanece pendiente.
