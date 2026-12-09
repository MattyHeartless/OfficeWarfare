# Decisiones y pendientes

## D14 · Escenario aportado y estado dinámico oficial

Adoptado ADR-006. El edificio es mapa inicial y el prototipo permanece seleccionable. Catálogo compartido, transformación de coordenadas explícita, MapRuntime sin motor, puertas/ascensor oficiales y protocolo v3. Salas y reconexión por mapa. Escalones solo donde el mapa los requiere. No se ejecuta Three.js ni se añade otra dependencia. Pendientes balance, coste en ocho GPUs/navegadores, LOD y representación física fina de hojas abiertas.

| ID | Decisión | Motivo | Estado |
|---|---|---|---|
| ADR-001 | Monorepo pnpm, cuatro paquetes de dominio | Compartir reglas sin acoplar motor y transporte | Adoptada, ver adr/001-foundation.md |
| ADR-002 | Colyseus 0.18, Node 24, 30/15 Hz, 8 jugadores | Punto de partida verificable; separar simulación de render | Adoptada como base, pendiente de carga |
| D-03 | Sin Zustand, DB, Redis o motor físico externo en fase 0 | No hay necesidad demostrada todavía | Adoptada |
| D-04 | Empate FFA compartido; empate de ronda sin ganador | Evitar desempate arbitrario antes de pruebas | Provisional, revisar fases 4/7 |
| D-05 | Blender ausente de rutas comprobadas; sin MCP expuesto | No depender de herramientas no disponibles | Revalidar fase 5 |
| D-06 | Servidor compilado incluye paquetes internos como JS | Evitar loaders TS en producción | Resuelta con esbuild en ADR-003 |
| D-07 | Pruebas Vitest con pool threads | Workers por proceso recibían EPERM en esta sesión | Adoptada y verificada |
| ADR-002 | FPS puro a 30 Hz, barrido AABB, cámara interpolada y FOV horizontal | Reutilizar movimiento en servidor sin acoplar motor; prototipo de colisión comprobable | Adoptada en fase 1, ver adr/002-fps-core.md |
| D-08 | Sombras estáticas sin avatares, dinámicas con cuerpos remotos | Ahorrar trabajo sin congelar sombras de personas | Aplicada en fase 2 |
| ADR-003 | Salas autoritativas, snapshots explícitos y servidor empaquetado | Compartir reglas y verificar SDK/browser sin acoplar render | Adoptada, ver adr/003-authoritative-movement.md |
| D-09 | Desactivar patchRate después de setFixedTimestep | Evitar ticker auxiliar que consumía delta y bajaba Hz reales | Medida y protegida por regresión |
| D-10 | Fondo de menú limitado a 15 dibujos/s; simulación/red siguen activas | Ocho clientes por software saturaban el entorno sin ese límite | Aplicada y medida; render de juego sin ese tope |
| D-11 | OW-2000 suministrada por el usuario como primer modelo | Usar el GLB/animaciones entregados antes de ampliar contenido | Incorporada como recurso visual, sin declarar combate completo |
| D-12 | Escena propia de primera persona y catálogo de recursos | Evitar clipping y separar presentación de autoridad, admitir otros modelos | Adoptada en ADR-004; no cambia reglas de movimiento/red |

## Pendientes con momento de resolución
- Fase 1: algoritmo de colisión/escalones, rango de sensibilidad y FOV, equipo de medición y comportamiento de pestaña oculta.
- Resuelto en fase 2: mensajes de snapshot Colyseus, sesión/reconexión y límites del transporte. Falta perfil prolongado de ancho de banda y muchas salas, fase 10.
- Fase 3: orden de acciones simultáneas, protección/tiempo de spawn, rewind y cancelación de recarga.
- Fase 4: calentamiento, revancha y final si quedan pocos jugadores.
- Fase 5: ubicación/versión de Blender, rig final, recursos originales y política de distribución del código.
- Fase 10: hosting, región, revisión de seguridad Node y presupuestos de operación.

Un cambio de decisión base debe explicar contexto, alternativa, consecuencias, migración y pruebas en un ADR; no basta con actualizar un diagrama.

## D13 - Primer combate y acceso LAN
Adoptado ADR-005: protocolo v2, estados e inventario oficiales, rayos actuales del servidor, plazos en ticks y contadores sin partida completa. Sin dependencias nuevas. `pnpm dev:lan` configura IP de red, origen y WebSocket; prueba LAN desde el mismo equipo registrada por separado. Rewind y respuesta visual predictiva siguen pendientes.
