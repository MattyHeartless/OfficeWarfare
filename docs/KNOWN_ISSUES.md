# Problemas y límites conocidos

| ID | Problema / evidencia | Impacto | Próximo paso |
|---|---|---|---|
| ENV-01 | Blender no encontrado en rutas comprobadas; sin herramientas MCP expuestas | No impide fase 1; sí pipeline de fase 5 | Localizar/instalar Blender oficial y comprobar exportación headless |
| ENV-02 | docker info rechaza acceso al motor | No se pueden ensayar contenedores en esta sesión | Revalidar permisos/servicio antes de fase 10 |
| ENV-03 | Bloqueo de procesos de fase 0 superado; Chromium requerido instalado | Resuelto para Playwright en fase 1 | Mantener suite E2E y de producción |
| ENV-05 | WebGPU requestDevice falla al cargar dxcompiler.dll, Windows error 87, en prueba específica | Render WebGPU sin acreditar; fallback WebGL2 sí funciona tras el fallo real | Revalidar en equipo/navegador con WebGPU operativo, sin modificar DLL del sistema desde el proyecto |
| ENV-04 | python es acceso Store; py 3.14.10 sí funciona | Scripts externos deben usar py o ruta explícita | Preferir Python embebido de Blender para modelado |
| BUILD-01 | Paquetes internos empaquetados en JS por esbuild | Resuelto: Node ejecuta servidor compilado sin tsx | Ver metafile y pruebas de producción |
| GAME-01 | Todos contra todos ya incluye reloj, victoria, resultados y vuelta a la espera (ADR-013) | Falta sesión humana, ciclo con ocho clientes y cierre por tiempo en una partida completa de navegador | Completar aceptación de fase 4; ver PROGRESS y TESTING |
| GAME-03 | Una orden de recarga recibida durante el intervalo entre disparos se descarta en las reglas de combate existentes | Puede ser necesario pulsar R otra vez tras dejar de disparar; observado en el duelo automatizado | Evaluar una cola de recarga en una mejora de combate separada |
| GAME-02 | Collider AABB cuadrado; escalones de hasta 0.22 m en el edificio, sin rampas; mesas con volumen completo | No simula cápsula ni espacio exacto bajo muebles; práctica conserva movimiento anterior | Revisar con mapas definitivos |
| SEC-01 | Validación, secuencias, cuotas por conexión, origen y aislamiento conectados/probados | Alcance limitado a movimiento/invitados; no endurecimiento completo de producción | Ver NET-01 y seguridad de fase 10 |
| PERF-01 | Ocho contextos gráficos y servidor medidos; falta hardware objetivo y sesiones largas/humanas | No se acredita 60 FPS en gama media ni carga de muchas salas | Ver PERFORMANCE y evidencia de fase 2 |
| BUILD-02 | Vite avisa de chunk de sesión/motor/SDK de ~1.65 MB sin comprimir | Primera carga mayor que la del menú (~232 kB) | Importación diferida activa; revisar grafo, caché y peso antes de producción |
| DEP-01 | msgpackr-extract opcional no ejecutó build nativo | Optimización de codec sin comprobar; transporte probado sin ella | Medir antes de autorizar el script de ese paquete |
| NET-01 | Validación/cuotas por conexión probadas; cuota por IP/reservas de sala no implementada | No se acredita endurecimiento completo para hosting público | Resolver antes de fase 10 |
| NET-02 | Predicción de contacto usa pose oficial reciente; avatar visible usa interpolación fija de 100 ms | Puede haber corrección al contacto con latencia; no es interpolación adaptativa | Medir con sesiones humanas y ajustar sin perder autoridad |
| NET-03 | Salas viven en memoria; reserva de reconexión dura 15 s | Reiniciar servidor o vencer reserva impide recuperar identidad anterior | UI permite entrar de nuevo; persistencia de cuentas es futura |
| NET-04 | Avatares procedurales provisionales, sin rig compartido/GLB | Presentación y movimiento de extremidades básicos | Pipeline de fase 5; no confundir con animaciones definitivas |
| ASSET-01 | OW-2000 sin .blend, manos, audio o LOD en el ZIP | Combate funciona con efectos/audio propios iniciales; falta pipeline artístico completo | Conservar fuente editable cuando esté disponible; fase 5 |
| ASSET-02 | Modelo visual en primera persona; personaje remoto todavía sin arma equipada | No hay sincronización de clips/arma de terceros | Incorporar al sistema de personajes/combate, sin confiar en animaciones como autoridad |

| COMBAT-01 | Impactos contra cajas actuales del servidor; avatares interpolados 100 ms detrás | Sin compensación histórica de latencia; acertar a objetivos rápidos puede resultar distinto de su pose visible | Diseñar rewind acotado y probar combate con latencia antes de competición pública |
| COMBAT-02 | Clips y disparos presentados tras confirmación; audio sintético básico | Sin predicción visual de disparos ni audio espacial completo | Refinar respuesta y audio sin conceder autoridad al cliente |
| COMBAT-03 | Resolución de combate en orden estable de ID | No garantiza intercambios simultáneos | Revisar política con diseño de rondas; ADR-005 |
| MAP-01 | Edificio de 150 684 triángulos y 56 materiales con visibilidad por piso | Pendiente medir ocho clientes gráficos de este mapa en GPU objetivo y balance competitivo | Perfil de memoria/draw calls y sesiones humanas; no se acredita 60 FPS |
| MAP-02 | Puertas con caja cerrada durante apertura; hojas abiertas sin collider fino | Aproximación del paquete, sin física de hoja giratoria | Refinar si afecta al combate; no aceptar pose del cliente |
| MAP-03 | Ascensor conserva X/Z del pasajero; datos originales incluyen losas en el hueco | No se camina/salta durante viaje; transporte oficial evita losas intermedias | Ver ADR-006; refinar antes de movilidad avanzada |
| MAP-04 | Marcas de objetos del JSON conservadas solo como fuente | Sin recogida de munición/arsenal o editor ficticio | Implementar con sus sistemas, sin controles vacíos |
| AUD-01 | La música del menú es el tema de *The Office*, sin licencia de uso | Aceptable solo para uso interno entre compañeros | Antes de publicar el juego, quitarla o cambiarla por una pista propia o con licencia (`assets/optimized/audio/home-theme.mp3`) |

Reconexión, salas, avatares provisionales, OW-2000 GLB, combate, salud, recarga y reapariciones funcionan. Faltan rig, manos, arma remota, bots, salas privadas, modos completos y despliegue público. Las pruebas multicliente son automatizadas; la prueba humana desde otros equipos queda a cargo de la sesión LAN solicitada.
