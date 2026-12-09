# Arquitectura técnica

## Apariciones distribuidas

ADR-016 añade un selector puro con semilla dentro de ArenaSimulation. El reparto de grupo reserva posiciones y considera los obstáculos y objetos de la ronda actual. PropHunt solicita ese reparto al iniciar la ronda; las reapariciones usan el mismo selector. El cliente conserva el contrato de posiciones oficiales de protocolo 12. Los 24 puntos del edificio permanecen en el catálogo de mapa.

## Señales de combate · protocolo 12

ADR-014 y ADR-015 añaden a la víctima los datos oficiales de su última eliminación y último daño. La presentación convierte esos datos en avisos, bordes rojos y dirección del impacto; no estima daño desde otros jugadores ni modifica la simulación. La intensidad y orientación del HUD se actualizan por niveles. Los apartados siguientes conservan las decisiones anteriores de salas y mapas.

## Partidas de Todos contra todos

ADR-013 separa modo y mapa de la sala y añade carga confirmada, cuenta, reloj oficial y resultados congelados. La conexión vive fuera de la escena del cliente para poder recrear el mapa manteniendo grupo e identidad. Los estados y mensajes se validan con protocolo 10. `ArenaSimulation` conserva la autoridad y usa exclusivamente sus pasos fijos para resolver la partida. Estado de verificación y límites actuales en PROGRESS y TESTING; los apartados anteriores describen entregas históricas.

## Mapas aportados por el usuario

El catálogo `game-config/maps.ts` separa datos de mapa, apariciones y geometría del motor. `ArenaSimulation` recibe un MapId; `MapRuntime` decide puertas y ascensor sin motor o reloj de pared. El cliente adapta su escena y consulta las mismas cajas para predicción y cámara. Protocolo v3 sincroniza mapa, puertas, altura, cola y pasajeros del ascensor. Las salas se agrupan por mapa y los tokens de reconexión se separan por ID. El edificio de seis pisos es la opción inicial; Corporate Floor de práctica se conserva. Ver ADR-006.

```mermaid
flowchart LR
  ZIP[ZIP del usuario] --> Import[import_map.py]
  Import --> GLB[GLB y WAV locales]
  Import --> Data[Datos compartidos]
  Data --> Maps[Catálogo de mapas]
  Maps --> Sim[ArenaSimulation y MapRuntime]
  Maps --> Client[Predicción y cámara]
  GLB --> View[BuildingScene Babylon]
  Sim --> Snapshot[Snapshot v3]
  Snapshot --> View
  Snapshot --> Client
```

## Ampliación de fase 3

`simulation/combat.ts` resuelve estados de OW-2000, inventario, rayos contra cajas, salud y eliminaciones. `ArenaSimulation` coordina movimiento, combate y aparición libre. `game-config/combatConfig` contiene balance; protocolo v2 valida el estado oficial de combate. No se añadieron dependencias.

`CombatPresentation` convierte cambios oficiales en clips, impactos reutilizados, sonidos sintéticos y cambios de HUD. `WeaponModel` sigue siendo solo presentación. React no avanza armas ni simula cuerpos. La práctica individual utiliza otra ArenaSimulation; una sala nunca acepta sus resultados. Ver ADR-005 y NETWORK_ARCHITECTURE para secuencia y límites de latencia.

## Recurso inicial de equipamiento
OW-2000 se integra como presentación, separada de simulación y red. weapon-assets.ts define modelo, sockets, clips y encuadre por ID; weapon-resources.ts resuelve a URLs locales de Vite. WeaponModel importa un AssetContainer y posee una escena/cámara de primera persona, animación visual y liberación de recursos. El mundo se renderiza primero y el equipamiento después, con profundidad independiente. PerformanceMonitor incluye geometría activa de ambas escenas. No se agregó inventario o disparo autoritativo en esta incorporación.

Estado: base adoptada en fase 0, FPS Core local en fase 1 y salas/movimiento autoritativo en fase 2. Combate, modos y ciclo de partida siguen pendientes. Ver archivos y aceptación en PROGRESS.

## C4 · contexto
```mermaid
flowchart LR
  P[Persona en escritorio] --> OW[Office Warfare]
  OW --> A[Recursos propios o con licencia]
  OW -. futuro .-> DB[Perfiles persistentes]
```

## C4 · contenedores
```mermaid
flowchart LR
  B[Navegador: React y Babylon] -->|HTTPS: archivos| CDN[Hosting de cliente]
  B <-->|WSS: intenciones y estado oficial| GS[Servidor de partidas Colyseus]
  GS --> SIM[Simulación independiente]
  GS -. necesidad futura .-> PG[PostgreSQL]
```

## Dependencias y componentes
```mermaid
flowchart TD
  Client[Cliente] --> Protocol[protocol: Zod y contratos]
  Server[Servidor] --> Protocol
  Client --> Simulation[simulation: contratos puros]
  Server --> Simulation
  Simulation --> Protocol
  Simulation --> Config[game-config: datos]
  Protocol --> Config
  Config --> Shared[shared: tipos]
  Simulation --> Shared
  Protocol --> Shared
```

Los paquetes internos exportan TypeScript fuente para Vite y herramientas TS; no se publican en npm. En fase 2 se resolvió el artefacto del servidor: esbuild empaqueta shared/game-config/protocol/simulation y Zod en dist/main.js, dejando core/ws-transport externos. El metafile prueba el grafo y el build impide incluir Babylon/React. Node arranca ese JS sin tsx; las pruebas de navegador y producción lo utilizan. Ver ADR-003.

## Componentes ejecutables de fase 2
```mermaid
flowchart LR
  UI[React: nombre y conexión] --> NM[NetworkManager: SDK y sesión]
  IM[InputManager] --> MP[MovementPredictor]
  MP --> NM
  NM <-->|WebSocket| AR[ArenaRoom]
  AR --> IG[InputGate: cuota y secuencia]
  IG --> AS[ArenaSimulation: reglas puras]
  AS --> AR
  NM --> SB[SnapshotBuffer]
  SB --> AV[RemoteAvatars]
  NM --> MP
```

Cada ArenaRoom posee ArenaSimulation e InputGate por sesión. Solo su transporte asigna client.sessionId; el payload no puede elegir quién se mueve. El servidor ejecuta la misma función pura de movimiento y añade colliders de otros jugadores. La sesión del cliente sigue siendo distinta de su presentación, y el diagnóstico no contiene tokens.

NetworkManager maneja reserva/conexión, validación de snapshots, RTT y reconexión; MovementPredictor conserva/repite pendientes; SnapshotBuffer interpola poses remotas; RemoteAvatars posee meshes/materiales/texturas temporales. Son representaciones procedurales provisionales, sin rig GLB todavía. El controlador de cámara no gobierna estados oficiales. Se eliminan avatares y recursos al salir.

El menú en grupo continúa enviando entradas neutras y recibiendo estado a 30/15 Hz. Su fondo se dibuja hasta 15 FPS, midiendo frames realmente dibujados. Con el mouse capturado se usa render sin ese límite. Las sombras solo cambian de política al cambiar presencia de avatares, evitando reiniciar el contador de refresco cada frame.

## Componentes ejecutables de fase 1
`createGameSession` coordina adaptadores, sin contener reglas de movimiento. `render-engine`/`engine-selection` negocian motor y renuevan canvas si falla WebGPU; `practice-scene` construye geometría visual separada; `InputManager` captura intenciones; `FixedLoop` decide pasos; `stepMovement` y `sweepAxis` resuelven el estado puro; `CameraController` presenta; `PerformanceMonitor` publica medidas cada 250 ms. React solo recibe estos resúmenes, ajustes y cambios de pausa, nunca posiciones por frame.

`practiceMap.solids` es la fuente de colisiones, no los meshes. La escena añade monitores, sillas y plantas decorativos. Los colliders de escritorio ocupan su volumen completo aunque visualmente tenga patas: es una simplificación de arena provisional. Geometría estática fusionada por material; sombras calculadas una vez sin otros avatares y por frame cuando hay cuerpos remotos y sombras activas.

El diagnóstico ampliado y `window.__officeDebug` de solo lectura están condicionados por `import.meta.env.DEV`. El build de producción se verifica en navegador sin ambas herramientas, tanto en local como conectado. La práctica individual no usa el servidor; el recorrido compartido sí recibe estado oficial, todavía sin combate o resultados.

## Cliente previsto

| Módulo | Responsabilidad y frontera |
|---|---|
| Render Engine | Inicializar WebGPU, fallar de forma visible o intentar WebGL2; escenas y liberación |
| Game Loop | Acumulador fijo y render variable; límite de recuperación tras pestaña oculta |
| Input Manager | Capturar intenciones, foco, mouse y teclas; nunca asignar posición oficial |
| Camera / Player Controller | Vista local y predicción usando simulación compartida |
| Character / Animation | Representación 1ª y 3ª persona y estados visuales |
| Weapon / Projectile | Presentación predictiva, modelos y efectos; autoridad en servidor |
| Collision | Adaptador visual y geometría compartida para predicción |
| Audio / Particle | Voces limitadas, sonido posicional, pools y limpieza |
| Map / Entity | Carga, instancias, IDs y ciclo de vida |
| Network | Secuencias, snapshots, reconciliación y reconexión |
| HUD | React a frecuencia limitada, suscripción a datos de presentación |
| Performance | Resolución/calidad y métricas; sin depuración expuesta en producción |

React no posee posiciones de entidades. Zustand solo se añadirá si menús y ajustes necesitan estado compartido real. Configuración → simulación → estado de presentación → render/HUD; los sistemas visuales no modifican el mundo oficial.

## Servidor previsto
Matchmaking y sesiones seleccionan sala; Room Management traduce mensajes. Dentro de cada sala, Match Lifecycle dirige fases; Authoritative Simulation aplica entradas fijas; Combat Validation e Inventory resuelven acciones; Spawn y Team Management asignan aparición/equipo; GameMode y Score Management deciden victoria. Anti-Cheat Validation aplica límites y auditoría en frontera y simulación. Ninguna clase controla transporte, colisión, combate y puntuación a la vez.

Propiedad del estado: cada sala es dueña de sus jugadores y entidades. No existen mapas globales compartidos entre partidas. Los managers se construyen por sala y se liberan al terminar. Integraciones persistentes se añadirán por interfaces cuando haya cuentas.

## Contratos iniciales
`shared`: Vec3, PlayerSnapshot, WorldSnapshot, MatchPhase, WeaponState y Disposable. `protocol`: PlayerInput validado y Guest. `game-config`: ModeDefinition, WeaponDefinition, MapDefinition y constantes iniciales. `simulation`: Simulation, CollisionWorld y GameMode. Son contratos iniciales, no el esquema definitivo de cada recurso ni una simulación funcional.

Antes de cargar archivos externos: completar esquemas de mapas, granadas, iluminación, audio, interacción y presupuesto; validar referencias y límites. No usar un `Record<string, unknown>` como puerta para contenido sin verificar.

## Ciclo de partida previsto
```mermaid
stateDiagram-v2
  [*] --> WaitingForPlayers
  WaitingForPlayers --> Warmup: mínimo presente
  Warmup --> Countdown: todos listos o plazo
  Countdown --> InProgress: termina cuenta
  Countdown --> WaitingForPlayers: faltan jugadores
  InProgress --> RoundEnded: modo por rondas
  RoundEnded --> Countdown: siguiente ronda
  RoundEnded --> MatchEnded: victoria final
  InProgress --> MatchEnded: tiempo o puntos
  MatchEnded --> Results
  Results --> Rematch: participantes aceptan
  Rematch --> WaitingForPlayers
  Results --> Disposed: sala vacía o plazo
  WaitingForPlayers --> Disposed: sala vacía
  Disposed --> [*]
```

Todas las transiciones serán del servidor. Antes de fase 4 definir plazos y política si falta gente durante Warmup o InProgress. No hay implementación de esta máquina en fase 0.

## Datos y recursos
Metros, segundos, radianes; Y arriba y avance +Z. IDs estables, sin objetos de Babylon en mensajes. Mapas distinguen mesh visual de AABB/cápsulas de colisión. Animaciones in-place no determinan posición. Assets se cargan por manifiesto versionado y se liberan al cambiar de sala.
