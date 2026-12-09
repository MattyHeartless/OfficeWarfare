# Red y autoridad

## Escenario de seis pisos · protocolo v3

Guest incluye `mapId`; el servidor usa `filterBy(['mapId'])` y vuelve a comprobarlo al autenticar una unión por ID. `input` añade E (`interact`) y selección contextual de piso (`liftFloor`: null o 0–5). Snapshot añade `mapId` y `mapState`: puertas con objetivo/plazo y ascensor con altura, destino, cola y pasajeros. Ninguna entrada contiene posiciones de cabina, puertas abiertas o identidad de pasajeros elegidos por el cliente. Los jugadores deben actualizar cliente y servidor juntos.

El servidor valida alcance y obstáculos para puertas/botones, contexto dentro de cabina para números, estado vivo/conectado y frecuencia de uso. Movimiento y disparos comparten las cajas de puertas. Durante transporte los pasajeros siguen la altura oficial; al bajar se retoma predicción normal. Se conservan interpolación, secuencias, cuotas y reconexión. Los tokens se guardan bajo una clave que incluye mapa para no restaurar otra escena.

La compensación histórica de tiros y otras limitaciones de fase 3 siguen pendientes. Incorporar un mapa no concede control del estado dinámico a los clientes.

## Base adoptada
Implementado en fase 2: Colyseus 0.18.30, salas de hasta 8 personas, simulación fija a 30 Hz y snapshots completos a 15 Hz. El cliente usa el SDK 0.18.10 para reservar sala mediante HTTP y transportar intenciones/estado por WebSocket. El render sigue siendo independiente. La pausa detiene únicamente la práctica local; en grupo solo libera el mouse y envía entradas neutras.

Fase 3 añade combate libre con un arma, salud, eliminaciones y reapariciones oficiales. No hay todavía equipos, reloj de partida, victoria o resultados finales. La compensación histórica de latencia queda pendiente; no se presenta como implementada.

## Mensajes y reloj
`inputSchema` v2 define secuencia, ejes, orientación y botones, sin posición, daño, vida, munición o puntos. Objetos estrictos rechazan claves adicionales y números no finitos. El servidor consume como máximo una entrada por persona y paso de 1/30 s; nunca recibe dt del cliente. Ejes normalizados impiden acelerar en diagonal. Las colisiones usan el mapa compartido y cajas de jugadores vivos.

Los snapshots v2 incluyen `combat`: vida, cargador/reserva, estado, plazos en ticks, contadores y último disparo. Las cajas oficiales del servidor deciden impactos y obstáculos. Una reconexión conserva inventario, salud y contadores; estar sin conexión no concede reinicio. El cliente deja de predecir movimiento al estar eliminado y reinicia su base al reaparecer. La práctica local usa la misma simulación, sin servidor ni objetivos ficticios. Ver ADR-005.

```mermaid
sequenceDiagram
  participant C as Cliente
  participant G as InputGate
  participant S as Simulación de sala
  participant V as Otros clientes
  C->>G: input v2 (fire, yaw, pitch, sequence)
  G->>S: una intención válida por tick
  S->>S: estado, cadencia y munición
  S->>S: rayo contra sólidos y jugadores vivos
  S->>S: daño, eliminación y plazo de reaparición
  S-->>C: snapshot v2 oficial a 15 Hz
  S-->>V: mismo estado oficial
  C->>C: animación, impacto, sonido y HUD
```

`arenaSnapshotSchema` es el contrato de red ejecutable: versión, tick, jugadores con ID, nombre, slot visual, conexión, orientación, última secuencia procesada y estado completo de movimiento (posición, velocidad, suelo, postura y flanco de salto), más medidas del servidor. Se envía como mensaje Colyseus `snapshot`, sin Schema/decoradores de estado. Los antiguos PlayerSnapshot/WorldSnapshot con salud siguen siendo contratos de diseño futuro; no describen el mensaje que usa esta fase. Antes de fase 3 se añadirán combate e inventario oficiales.

El SDK confirma la reserva de sala y el cliente espera el primer snapshot antes de enviar entradas. Ping con nonce devuelve el mismo nonce; RTT se mide con reloj monotónico local. No se usan fechas de cliente como autoridad.

## Reloj del servidor
ArenaRoom usa `setFixedTimestep` a 30 Hz. **Después** configura `patchRate = null`: invertir el orden en esta versión dejaba un segundo temporizador que consumía el delta del reloj y reducía la frecuencia efectiva. La prueba de regresión exige al menos 48 pasos en 2.2 s y frecuencia observada mayor de 27 Hz. No se usa el método obsoleto setPatchRate. La simulación pura recibe un paso constante desde fpsConfig, derivado de networkConfig.simulationHz.

```mermaid
sequenceDiagram
  participant P as Entrada local
  participant C as Cliente
  participant S as Sala autoritativa
  P->>C: intención n
  C->>C: simular y guardar n
  C->>S: input v1, secuencia n
  S->>S: validar tamaño, frecuencia, orden y estado
  S->>S: tick fijo, movimiento y colisión
  S-->>C: snapshot, tick y última secuencia
  C->>C: corregir base oficial y repetir no confirmadas
  C->>C: interpolar otros jugadores
```

## Predicción y sincronización implementadas
- MovementPredictor aplica intenciones locales inmediatamente a 30 Hz y conserva hasta 120 entradas. Al llegar estado oficial descarta secuencias confirmadas, repite pendientes y cuenta correcciones. Se congela el envío si el buffer alcanza el límite.
- InputGate valida orden y guarda hasta 8 entradas por jugador. Si la cola se llena, descarta la más antigua y registra el descarte. Acumular entradas nunca concede pasos extra.
- Si no hay entrada para un paso, el servidor aplica gravedad/frenado neutros, conservando el flanco de salto hasta una nueva entrada para evitar saltos repetidos por jitter. El reloj del mundo siempre avanza.
- SnapshotBuffer conserva 32 estados y presenta a otros jugadores con 100 ms de retraso fijo. Interpola posición y giro por el ángulo corto; sin extrapolación ilimitada. Ajuste adaptativo del retraso queda pendiente.
- La predicción de contacto con otras personas usa su última pose oficial; el avatar visible usa la pose interpolada. Pueden aparecer correcciones al chocar con personas bajo latencia, y no se afirma paridad visual perfecta.
- Secuencias duplicadas/antiguas se rechazan. Al reconectar se descarta cola vieja y se retoma después de la última secuencia confirmada/descartada por servidor, sin duplicar acciones.
- Pérdida de foco limpia controles y libera el mouse. La pestaña sigue recibiendo estado; al volver el acumulador limita la recuperación a 100 ms. El menú dibuja su fondo a 15 FPS para reducir carga; red/simulación no se pausan por ese límite.

## Combate previsto
Cadencia, estado, munición y postura validados en sala. Lag compensation conserva poses históricas por hasta 200 ms iniciales; rewind solo para consulta de impactos y nunca para alterar el mundo actual. Orientación y momento se acotan a historia y latencia observada por servidor. No se acepta un jugador objetivo o daño calculado por cliente. Objetos lanzables se integran y colisionan en servidor; humo y destello comparten evento y duración oficial.

## Sesión y reconexión implementadas
Nombre de invitado validado; sessionId lo asigna Colyseus. onDrop neutraliza/descarta entradas y llama allowReconnection durante 15 s. El avatar reservado permanece visible como reconectando y sigue teniendo colisión; el servidor lo frena y aplica gravedad. onReconnect conserva identidad, ubicación y nombre; onLeave libera plaza, cuerpo y cola. Las apariciones buscan puntos físicamente libres aunque otra persona se haya movido a un punto ajeno.

El SDK hace reintentos automáticos, con demoras acotadas de 300–2000 ms. El cliente no envía ni encola acciones durante el corte. sessionStorage guarda el token solo en esa pestaña para recuperar tras recarga; salir voluntariamente lo borra. Los errores de transporte se registran por categoría/código, sin imprimir URLs o tokens. Snapshot/debug y evidencia no incluyen tokens. Tras caída del proceso servidor no se pueden restaurar salas perdidas en memoria.

## Límites y seguridad
Aplicados y probados: 1024 bytes máximos entrantes en WebSocket antes de procesar el mensaje; 60 mensajes/s por conexión (Colyseus e InputGate); validación estricta de versión/nombre/entrada; orden de secuencias y colas acotadas; rechazo de mensajes de posición/datos extra; cinco entradas inválidas cierran la conexión; guardia de origen en el upgrade WebSocket. Cada sala posee su mundo y usa client.sessionId, sin aceptar un ID de jugador enviado como autoridad.

CLIENT_ORIGINS configura orígenes permitidos. Clientes sin Origin (SDK Node/pruebas) están admitidos: la guardia no equivale a autenticación. No hay cuentas ni salas privadas. Faltan cuota por IP/creación de salas y validación de despliegue WSS/HTTPS antes de producción pública. No declarar protección antitrampas completa ni validación de daño que todavía no existe.

## Pruebas y límites de evidencia
Integración con SDK y sockets reales: autoridad, ocho plazas, novena rechazada, separación de salas, secuencias/cuotas/payload, origen, reconexión y expiración. Navegador: dos procesos Chromium, ocho contextos independientes, cuerpos visibles, movimiento confirmado por otra persona, corte real de sockets de 5 s y recarga sin cambiar identidad. Proxy TCP de tests aplica RTT 0/80/150/250 ms y jitter ±15 ms por dirección, conserva orden de bytes y verifica convergencia al soltar controles.

La expiración se prueba con ventana reducida a 0.6 s en integración, no con una sesión humana de corte de 20 s. No se realizaron partidas humanas, perfiles p50/p95 de red de larga duración o pruebas de muchas salas. Los contadores del HUD son estimación JSON; el proxy mide bytes TCP reales agregados, incluyendo matchmaking y protocolo. WebSocket sigue siendo fiable: no se simulan pérdidas de datagramas UDP inexistentes. Ver TESTING y evidence/phase-2 para resultados concretos.
