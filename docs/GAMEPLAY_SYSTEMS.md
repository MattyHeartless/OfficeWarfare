# Sistemas de juego

## Edificio de seis pisos

El escenario inicial permite caminar por Mantenimiento, Contabilidad, Administración, Recursos Humanos, IT y Oficina del Jefe. E usa puertas cercanas y botones del ascensor. Dentro de la cabina, 1–6 elige destino; durante el viaje no se puede salir ni saltar. El servidor impide cerrar sobre un jugador y abre únicamente en el piso de llegada. Las escaleras permiten subir sin saltar con escalones de hasta 0.22 m; no se añadió esa ayuda al mapa de práctica.

El selector Escenario conserva Corporate Floor. Cambiar mapa requiere salir de la sala y recargar la vista. Cada sala pertenece a un mapa; combate e inventario continúan con las reglas de fase 3. Las marcas de objetos del ZIP no se presentan como armas o munición recogibles: ese sistema sigue pendiente.

## Implementación de fase 3

OW-2000 permite un disparo por click izquierdo, apuntado con botón derecho y recarga con R. Hay 12 balas en cargador, 60 de reserva, 25 de daño virtual y 100 de vida. Se necesitan cuatro aciertos sobre un jugador sin protección. La cadencia máxima es cinco disparos/s; no se dispara al equipar, recargar, correr sin apuntar, estar eliminado o desconectado. Los plazos se redondean hacia arriba a ticks de 30 Hz. Recargar un cargador lleno o sin reserva no crea acciones ni munición.

Al eliminar, el servidor suma una eliminación y una caída, detiene el cuerpo y busca un punto libre a partir de tres segundos. Se conserva la puntuación del recorrido. La protección dura un segundo o hasta disparar. Si no hay punto libre, se reintenta en pasos posteriores. Esto es combate libre de prueba; el modo FFA con reloj, resultados y revancha corresponde a fase 4.

El servidor resuelve primero movimiento y después disparos en orden estable de ID. No se conceden dos eliminaciones por un mismo cuerpo ni se garantizan intercambios simultáneos. El rayo sale de los ojos oficiales; usa cajas de colisión, sin daño por zonas ni compensación histórica de latencia. El cliente muestra animaciones, sonidos sintéticos originales, impactos reutilizados y confirmación de acierto después del estado oficial. React recibe cambios de HUD y no mueve entidades.

La posición del modelo se elevó y se corrigió su giro Y. Una prueba de geometría comprueba Muzzle delante de Hammer; capturas de pantalla ancha comprueban encuadre normal y ADS. El ZIP y GLB originales no cambian. Faltan manos, rig y arma equipada en avatares remotos.

Fases 1–2 implementan movimiento local/compartido y colisión; daño, armas y modos siguen siendo diseño futuro. Ver PROGRESS y TESTING para distinguir implementación de planes.

## Movimiento (fase 1)
Implementado en packages/simulation/src/movement.ts y collision.ts: posición de pies, velocidad, suelo, postura y flanco de salto. Cada paso dura 1/30 s, determinado por fpsConfig, sin reloj o motor gráfico. Ejes normalizados, aceleración/frenado, gravedad, salto único por pulsación, velocidad por postura y reducción al apuntar. Barrido AABB por ejes Y/X/Z impide atravesar paredes delgadas y permite deslizarse; la caja del jugador es una aproximación cuadrada, no una cápsula. No hay pendientes ni subida automática de escalones: las plataformas se superan saltando.

Agachado reduce collider a 1.1 m; levantarse exige espacio para 1.8 m. La cámara interpola posición, suaviza altura/zoom y limita su ojo bajo techos. Orientación del mouse inmediata. FOV horizontal 70–110°, sensibilidad 0.3–3, balanceo opcional desactivado por defecto. El paso bajo real tiene techo a 1.3 m. Primera persona todavía sin brazos/equipamiento, por tanto weapon bob y animaciones de arma corresponden a fases 3/5/6.

InputManager captura Pointer Lock, limpia botones al salir, perder foco u ocultar pestaña. Esc libera el mouse explícitamente. FixedLoop acota recuperación a 100 ms y se pausa en el recorrido local; la futura partida en red no pausará la simulación del servidor.

## Movimiento compartido (fase 2)
ArenaSimulation posee los estados por sala y decide posición/velocidad/suelo/postura. Los jugadores se bloquean entre sí mediante AABB; las apariciones buscan un punto físicamente libre, no solo un slot sin asignar. InputGate acepta secuencias crecientes, limita colas y nunca concede más pasos por enviar más mensajes. Caídas sin entrada siguen aplicando gravedad; durante pérdida de conexión se frena al jugador y se reserva su identidad 15 s.

El cliente predice y reconcilia con entradas pendientes; otros cuerpos se interpolan 100 ms detrás del estado recibido. Avatares de oficina provisionales muestran giro, agachado, desplazamiento básico y nombre. No hay salud o animación de combate inventadas. Pausar el menú en grupo no detiene al servidor; salir sí elimina el cuerpo de la sala. La captura de mouse no limpia una tecla válida que haya llegado antes de la notificación pointerlockchange; una prueba de navegador reproduce esa condición.

## Armas (fases 3 y 6)
WeaponDefinition contiene estadísticas, recursos y tipo de disparo. Separar definición inmutable de estado por jugador: cargador, reserva, arma activa, estado, último tick y fin de acción. Usar ticks para plazos y redondeo documentado. Ningún temporizador visual concede munición.

```mermaid
stateDiagram-v2
  [*] --> Equipping
  Equipping --> Idle
  Idle --> Aiming
  Aiming --> Idle
  Idle --> Firing
  Aiming --> Firing
  Firing --> Idle: fin de cadencia
  Firing --> Empty: sin munición
  Idle --> Reloading
  Empty --> Reloading
  Reloading --> Idle: termina recarga
  Idle --> Sprinting
  Sprinting --> Idle
  Idle --> Unequipping
  Aiming --> Unequipping
  Empty --> Unequipping
  Unequipping --> Equipping: otra arma
```

Antes de implementación, definir cancelación de recarga, prioridad de entradas simultáneas y retorno de Firing a Aiming. Disparo automático exige botón sostenido; semiautomático solo flanco; escopeta consume una unidad y lanza varios rayos. ADS, sprint y equipamiento limitan acciones según estado. Separar retroceso visual y dispersión oficial reproducible mediante semilla del servidor.

## Lanzables (fase 6)
Contrato pendiente: tipo, cantidad, velocidad inicial, gravedad, radio, restitución, mecha, duración, intensidad, daño virtual y referencias de efectos. Base común Throw → Flight → Effect → Expired. Servidor calcula trayectoria y rebotes contra colliders del mapa. Pools locales para partículas; los cuerpos decorativos nunca modifican daño o posición oficial. Humo y destello requieren pruebas de consistencia y comodidad visual.

## Personajes y animación (fases 5 y 8)
Movimiento inferior: Idle, WalkForward, WalkBackward, StrafeLeft, StrafeRight, Run, CrouchIdle, CrouchWalk, Jump, Falling, Landing. Acción superior: Equip, Fire, Reload, Throw; estado global Eliminated y Respawn. Primera persona: Idle, Draw, Holster, Fire, Reload, EmptyReload, Aim, Sprint, Inspect y GrenadeThrow. Mezclar por máscaras si el rig lo permite, transiciones ajustables y sin root motion autoritativo. Comprobar sockets, manos, clipping de cámara y representación remota de recarga.

## Vida, inventario, puntos y aparición (fases 3–4)
Servidor valida identidad/sala y existencia del atacante. Solo el servidor registra impactos y eliminación una vez por vida; evento con ID evita duplicar audio/HUD. Inventario aplica capacidad, reserva y restricciones de slot. Puntos pasan al modo. Spawn elige candidatos dentro de límites y lejos de amenaza. Al reaparecer reiniciar acciones pendientes y limpiar entradas sostenidas. Política exacta de protección pendiente de pruebas de mapa.

## Eventos y presentación
Separar eventos efímeros (sonido/impacto) del estado recuperable (vida, cargador, fase). Reconexion debe reconstruir el segundo sin repetir el primero. IDs de evento por sala y tick, cola limitada; materializar pools solo tras medir necesidades. El HUD recibe valores agregados, no todo el estado cada frame.

## Extensión
Nuevo equipamiento agrega definición validada y recursos; nueva familia de comportamiento implementa una estrategia con pruebas. Nuevo modo implementa GameMode y configuración. Nuevo mapa agrega definición, colliders y exportación versionada. No usar condicionales de ID repartidos por los sistemas principales.
