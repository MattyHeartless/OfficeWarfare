# ADR-003 · Salas autoritativas y artefacto de servidor

Fecha: 2026-12-08. Estado: adoptada para fase 2.

## Contexto
El usuario autorizó el siguiente paso tras FPS Core. Se necesita probar personas conectadas, no bots, preservando la simulación independiente y la frontera de autoridad. Los paquetes internos exportaban TS fuente y no eran consumibles directamente por el servidor JS compilado.

## Decisión
Bundlear paquetes internos y validadores con esbuild 0.28.2 para Node 24, dejando Colyseus core/ws-transport como dependencias externas. Metafile registra el grafo y rechaza incluir Babylon/React. Node ejecuta dist/main.js sin tsx. No se publican paquetes internos ni se añade otra herramienta monorepo.

ArenaRoom traduce eventos/transporte; InputGate valida orden/cuota/cola; ArenaSimulation calcula estados y colisión sin reloj o motor; guestSchema/inputSchema/arenaSnapshotSchema fijan la frontera. Máximo una entrada por jugador y tick. 30 Hz de simulación, snapshots completos a 15 Hz mediante mensajes Colyseus. Sin Schema de estado para esta primera forma explícita de snapshot, sin inventar salud o resultados.

Client NetworkManager posee conexión/reserva, MovementPredictor repite pendientes y SnapshotBuffer interpola otros cuerpos. RemoteAvatars dibuja representaciones procedurales provisionales; no es el rig definitivo. React recibe estado de conexión/roster y medidas, nunca posiciones por frame. Pausa del menú en grupo conserva el reloj del servidor.

## Detalle del reloj y regresión
Con Colyseus 0.18.30, configurar patchRate=null antes de setFixedTimestep dejaba un ticker auxiliar compartiendo clock.deltaTime: medimos ~7.7 Hz aunque la simulación costaba menos de 0.1 ms. Configurar el loop primero y luego la propiedad pública patchRate=null elimina ese reloj auxiliar. Se añade prueba de frecuencia real y se exige >27 Hz en escenarios de latencia. No se utiliza setSimulationInterval ni setPatchRate, marcados obsoletos en la versión instalada.

## Sesiones y límites
Invitados anónimos, origen configurable, mensajes de hasta 1024 bytes y 60/s por conexión, nombres/entradas estrictos y colas 8 servidor/120 cliente. allowReconnection reserva 15 s; al perder conexión se descartan controles y al recuperar se usa estado oficial completo. Token solo en sessionStorage, sin exportarlo al diagnóstico o logs. La salida libera todo; un reinicio de proceso pierde la sala. Cuentas, Redis, DB, cuotas por IP y despliegue público quedan para su necesidad/fase.

## Consecuencias y verificación
Snapshots completos consumen más ancho de banda que parches; medir antes de optimizar. Colisión de otras personas en predicción usa pose oficial reciente, mientras el render tiene 100 ms de retraso. Correcciones de contacto son posibles bajo latencia. Se verifican límites y sesiones con SDK, ocho contextos gráficos en dos procesos de navegador, proxy TCP con latencia/corte y cliente/servidor compilados. El fondo de menú se limita a 15 FPS tras observar saturación del render por software con ocho ventanas; eso no reduce el tick de red.
