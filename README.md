# Office Warfare

Repositorio: [MattyHeartless/OfficeWarfare](https://github.com/MattyHeartless/OfficeWarfare).

La OW-2000 tiene efecto original de disparo, centrado para quien dispara y con dirección/volumen por distancia para otros jugadores. El audio se activa al pulsar Entrar; la recarga todavía usa un tono provisional. Fuente reproducible y procedencia en `tools/asset-pipeline/generate_weapon_audio.py` y `assets/source/weapons/ow-2000/audio.json`.

**Nuevo escenario inicial: Edificio Office Warfare, con seis pisos.** Recurso aportado en `assets/scenario/officewarfareScene.zip`, integrado con texturas, colisiones, puertas animadas, escaleras y ascensor compartido. **E** usa puertas y botones cercanos; dentro del ascensor, **1–6** elige destino. En el menú, **Escenario** permite volver a Corporate Floor de práctica; salir de la sala antes de cambiar.

Cliente y servidor usan ahora **protocolo v3** y deben reiniciarse juntos. El edificio amplía el contenido de combate libre; la partida FFA de fase 4 sigue pendiente. Ver [decisión de integración](docs/adr/006-imported-building-map.md).

FPS competitivo de oficinas ficticias, estilizado y sin violencia gráfica. **Fase 3: combate libre autoritativo.** Hasta ocho personas pueden moverse, disparar, recargar, eliminar, reaparecer y reconectar. Las partidas con reloj, victoria, resultados y revancha corresponden a fase 4.

**Arma inicial: OW-2000**, suministrada por el usuario en GLB. Modelo elevado y orientado hacia delante, con animaciones conectadas a disparos y recargas oficiales. En desarrollo, Esc → **Modelo OW-2000** permite además previsualizar los clips. No incluye manos ni arma equipada en avatares remotos.

Para probar en otros equipos de la misma red: **`pnpm dev:lan`** e ingresar a la URL por IP que imprime. En esta sesión: http://10.10.30.28:5173/. Ver [pruebas LAN](docs/DEPLOYMENT.md).

## Prop Hunt

**Sala de espera:** al conectar en grupo (cualquier escenario) se entra a una sala donde se ve el nombre y personaje de cada quien. Cada persona marca **Estoy listo** y quien creó la sala pulsa **Iniciar partida**. En Prop Hunt, quien creó la sala elige tiempo de cacería, tiempo para esconderse y número de rondas. **1** y **2** (o la rueda) cambian de arma: pistola y rifle M4. **Tab** muestra los puntos y al final hay un podio con los personajes de los tres primeros. Luego cada quien pulsa **Entrar a la partida**. `LOBBY=0` en el servidor la desactiva (pruebas automáticas).

En el menú, **Escenario → Prop Hunt**. A solas sirve para probar disfraces; con dos o más personas en **Oficina en grupo** empiezan las rondas. **F** convertirte en lo que miras, **X** volver a ser godín, **T** quedarte quieto, **Q/R** girar. Detalle y límites en [ADR-012](docs/adr/012-prop-hunt.md). El protocolo actual es el 7.

## Inicio

Requisitos: Node.js 24 (mínimo 24.13.0), pnpm 10.18.2. Usar una revisión de seguridad vigente de Node 24 para despliegue; esta máquina tiene 24.13.0.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Cliente: http://127.0.0.1:5173. **Explorar solo** permite practicar el arma sin servidor ni objetivos. Para jugar con otras personas, ejecuta `pnpm dev`, elige **Oficina en grupo**, escribe tu nombre y pulsa **Conectar a una sala**. Cuando conecte, pulsa **Entrar a la sala** para controlar el mouse. Abre otro navegador o una ventana privada y repite: se unirán a una sala disponible de hasta ocho personas. El servidor usa ws://127.0.0.1:2567. Hay combate libre y contadores individuales, sin partida cronometrada todavía.

Esc abre ajustes y libera el mouse; en grupo el servidor sigue avanzando. **Salir de la sala** vuelve a la práctica local. Una caída breve conserva identidad y plaza durante 15 segundos; al recargar la misma pestaña se intenta recuperar su reserva. El token queda en sessionStorage y no se muestra ni se registra en logs. Reiniciar el servidor elimina las salas en memoria.

WASD mueve; Shift corre; mantener C agacha; Espacio salta; mouse mira; click izquierdo dispara; click derecho apunta; R recarga; al vaciarse el cargador se recarga autom?ticamente si hay reserva; Esc libera el mouse. Cada click dispara una vez. Cargador de 12, reserva de 60 y 100 de vida; cuatro aciertos eliminan. Se reaparece después de tres segundos en un lugar libre, con un segundo de protección que termina al disparar. En grupo abrir el menú no concede invulnerabilidad. Los ajustes de campo de visión, sensibilidad, resolución, sombras y balanceo duran la sesión.

En el menú, **Crear personaje** abre el editor 3D. Elige piezas y colores y pulsa **Guardar personaje** para recuperar el aspecto desde ese navegador. Si ya hiciste un personaje en la demo, usa **Copiar receta** allí y **Importar desde la demo** en el editor del juego. Al conectar a una sala, los demás verán tu personaje guardado, con la pistola en la mano y animaciones de movimiento, mirada, disparo y mecanismo de recarga. Para cambiarlo, sal de la sala, abre el editor y vuelve a conectar. El servidor y los clientes usan el protocolo 4.

Se intenta WebGPU y, si no está disponible o no logra iniciar, WebGL2. Para comprobar la alternativa directamente: http://localhost:5173/?renderer=webgl2. En este entorno se verificó WebGL2; WebGPU encontró un problema del cargador de Windows (`dxcompiler.dll`) y su render sigue pendiente de comprobar en un equipo compatible.

```sh
pnpm typecheck
pnpm test
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
pnpm test:production
pnpm test:multiplayer
# O todas las comprobaciones anteriores:
pnpm check:all
```

El servidor compilado se inicia con `pnpm --filter @office/game-server start`. PORT y HOST se leen del entorno; .env.example documenta los valores. El servidor no carga archivos .env automáticamente; exportar las variables en la terminal o usar Node `--env-file` al iniciarlo. Vite sí admite sus archivos .env.

## Alojar para otras personas

Con el túnel de Cloudflare apuntando a `127.0.0.1:5173`, usa la versión compilada: carga bastante más rápido que `pnpm dev`.

```powershell
pnpm host
```

Compila cliente y servidor y los sirve juntos. `pnpm host --skip-build` salta la compilación. La dirección pública es `https://officewarfare.foodiesmx.com`; solo una persona a la vez debe tener el túnel encendido. Cada máquina necesita su `.env` (copia de `.env.example` con `GOOGLE_CLIENT_ID`).

## Estructura

| Ruta | Responsabilidad |
|---|---|
| apps/client | Babylon, entrada, cámara, loop fijo, escena y diagnóstico; React para menús/HUD |
| apps/game-server | Salas Colyseus, autoridad de movimiento, validación, cuotas y reconexión |
| packages/shared | Tipos de dominio sin dependencias de motor |
| packages/game-config | Balance inicial y contratos de contenido |
| packages/protocol | Entradas, invitados, snapshots y ping validados con Zod |
| packages/simulation | Movimiento, colisiones y mundo por sala sin motor gráfico; modos pendientes |
| assets | Fuentes, exportaciones y registro de procedencia |
| tools | Inspección y lugares previstos para herramientas de contenido |
| infrastructure/docker | Reglas para preparar contenedores en fase 10 |
| tests | Unitarias, integración y navegador |

Comenzar por [progreso](docs/PROGRESS.md), [roadmap y aceptación](docs/ROADMAP.md), [diseño de juego](docs/GAME_DESIGN_DOCUMENT.md), [arquitectura](docs/ARCHITECTURE.md), [pruebas](docs/TESTING.md) y [problemas conocidos](docs/KNOWN_ISSUES.md).

El proyecto aún no declara una licencia de distribución del código. El modelo y texturas OW-2000 fueron suministrados para este proyecto; su procedencia consta en assets/LICENSES.json. El ZIP original se conserva.

El servidor compilado incluye los paquetes internos en JavaScript mediante esbuild; no necesita tsx para ejecutarse. CLIENT_ORIGINS permite configurar los orígenes de navegador admitidos en WebSocket (lista separada por comas). HOST sigue siendo 127.0.0.1 por defecto. La preparación de hosting público, HTTPS/WSS y carga de muchas salas corresponde a la fase 10.

### Probar en la red local (sin túnel)
`pnpm host --lan` hace lo mismo que `pnpm host` y además abre el puerto 5173 a la red: otras computadoras entran por `http://IP-DE-ESTA-MAQUINA:5173` (la IP aparece al arrancar). El túnel de Cloudflare sigue funcionando al mismo tiempo. El inicio con Google no funciona por IP (Google no acepta IP privadas); ahí se juega como invitado. Si Windows pregunta por el cortafuegos, permite el acceso en redes privadas.
