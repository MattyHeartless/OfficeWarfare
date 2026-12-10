# Ejecución y despliegue

## Cuentas (Google + SQLite)

El servidor de juego abre además la API de cuentas en `API_PORT` (2575) y Vite la expone en `/api`. La base de datos es `data/office-warfare.db` (ignorada por git; respaldarla copiando la carpeta con el servidor apagado). Para activar el botón de Google: crear en Google Cloud un cliente OAuth de tipo "Aplicación web", con orígenes de JavaScript `http://localhost` y `http://localhost:5173`, y poner `GOOGLE_CLIENT_ID=...` en `.env` en la raíz. No se usa el secreto de cliente. Sin ese ID solo se puede entrar como invitado. Con túneles de Cloudflare de dirección aleatoria Google no permite iniciar sesión.

## Escenario nuevo · compatibilidad

Cliente y servidor deben reiniciarse juntos: el edificio usa protocolo v3. `pnpm dev:lan` compila primero el servidor; la portada abre el edificio de seis pisos. El selector conserva Corporate Floor y requiere salir de la sala antes de cambiar. Unir dos navegadores exige elegir el mismo escenario. Prototipo directo: `/?map=corporate-floor-practice`; edificio: `/?map=office-tower`.

La comprobación LAN actual detecta el mapa abierto: el edificio guarda `docs/evidence/office-tower/lan.json` y conserva el informe histórico de fase 3. En la entrega se comprobó http://10.10.30.28:5173/ desde dos contextos del mismo PC; falta la prueba humana desde otro dispositivo. Cliente y servidor escuchan en 0.0.0.0:5173 y 0.0.0.0:2567. Se usa la sesión normal `pnpm dev:lan`, sin servicio de Windows ni arranque automático.

## Pruebas en red local · fase 3

Ejecutar `pnpm dev:lan`. Compila el servidor y levanta cliente en `0.0.0.0:5173` y partidas en `0.0.0.0:2567`. Detecta la IP de una interfaz física, omitiendo WSL/Hyper-V/VPN; `LAN_HOST` permite elegirla si hay varias. Configura `VITE_GAME_SERVER_URL` y `CLIENT_ORIGINS` con esa IP. No se alteran las opciones locales de `pnpm dev`. Ctrl+C detiene ambos procesos.

En esta sesión: **http://10.10.30.28:5173/**, Wi-Fi. Abrir esa misma URL en cada equipo de la red, elegir Oficina en grupo, conectar y entrar a la sala. Esta IP puede cambiar con DHCP. Los servicios de pruebas automatizadas deben estar detenidos antes de iniciar el cliente del proyecto; Vite impide duplicar su proceso.

Comprobación reproducible: definir `LAN_URL` con la URL impresa y ejecutar `node tools/check-lan.mjs`. Abre dos contextos reales por IP, comprueba HTTP, WebSocket al servidor, misma sala, HUD y Pointer Lock; guarda `docs/evidence/phase-3/lan.json`. Corre desde este PC y no sustituye la prueba de acceso desde otro dispositivo. No se modificaron reglas del firewall; existían reglas activas para Node en el perfil público de Wi-Fi. Si otro equipo no alcanza la URL, revisar aislamiento de clientes de Wi-Fi y permisos de los puertos 5173/2567.

HTTP por IP utiliza WebGL2 cuando el navegador no permite WebGPU fuera de un origen seguro. Esta sesión es de desarrollo en red local; HTTPS/WSS y publicación por Internet corresponden a fase 10.

## Disponible hasta fase 2
`pnpm install --frozen-lockfile`, `pnpm dev`, `pnpm build`. Cliente estático en apps/client/dist; servidor empaquetado en apps/game-server/dist. `pnpm --filter @office/game-server start` ejecuta el servidor compilado sin tsx y ofrece salas corporate-arena. HOST por defecto 127.0.0.1, PORT 2567. En un contenedor será necesario HOST=0.0.0.0. No hay endpoint propio de salud ni contenedor ensayado todavía.

## Añadido en fase 1
El cliente compilado permite práctica FPS local sin servidor de partidas. `pnpm test:production` abre el build con Vite preview, verifica Pointer Lock/pausa y comprueba que no se expone el diagnóstico de desarrollo. `pnpm check:all` ejecuta tipos, unitarias/integración, build, E2E y smoke de producción. Vite preview es herramienta de comprobación local, no hosting de producción. No se desplegó ningún servicio público.

## Añadido en fase 2
Cliente y servidor compilados se prueban también juntos con dos contextos reales. El servidor es un bundle ESM de esbuild para Node 24, con Colyseus como dependencia externa. El metafile queda junto al JS; no hay importación runtime de paquetes @office con fuente .ts. CLIENT_ORIGINS configura el guardia de origen de WebSocket. El cliente usa VITE_GAME_SERVER_URL si existe; por defecto ws/wss del hostname actual al puerto 2567. Cambiar una variable VITE requiere reconstruir el cliente.

`pnpm test:multiplayer` usa servidor compilado 2568, proxy de tests 2570 y cliente Vite 5180. Esas herramientas son exclusivas de tests, sin endpoint administrativo o simulación de latencia en el juego publicado. Los tests cierran sus procesos al terminar. `pnpm check:all` las incluye al final. No ejecutar a la vez otro Vite del mismo proyecto; el bloqueo de comando evita mezclar variables/env entre instancias.

## Separación prevista
Cliente: hosting estático/CDN con HTTPS. Servidor: servicio Node independiente con WSS por proxy que permita Upgrade y conexiones largas. VITE_GAME_SERVER_URL será pública y se consume en fase 2; ahora no conecta. Variables VITE_ nunca contienen secretos. Límites de origen y cuotas deberán verificarse antes de acceso público.

## Docker y Coolify (fase 10)
Directorio reservado en infrastructure/docker. No se entregan Dockerfiles sin ensayar. Diseñar imagen multietapa con Node 24 en revisión vigente y pnpm fijado, instalación congelada, build y ejecución con usuario sin privilegios. Excluir .git, fuentes .blend, cachés y secretos. Al incorporar paquetes shared al servidor, asegurar artefacto JS autocontenido o workspace compilado antes de crear imagen.

Compose tendrá cliente/proxy y servidor separados. No añadir PostgreSQL ni Redis hasta necesitarlos. Coolify: dominios separados, certificado automático, variables por servicio, puerto interno 2567 y WSS; ensayo con dos navegadores desde redes distintas. El proxy requiere timeout compatible con partida/reconexión.

## Operación futura
Salud y disponibilidad para nuevas salas separados; al cerrar instancia, dejar de asignar salas y terminar/transferir según política documentada. Logs estructurados con sala/tick/evento sin tokens. Métricas: salas, conexiones, tick, colas y errores. Rollback de cliente y servidor con versión de protocolo compatible; rechazar versiones incompatibles con mensaje visible. Respaldo de base de datos solo cuando exista persistencia.

## Limitaciones del entorno
Docker CLI y Compose instalados, pero consulta al motor rechazada por permisos en esta sesión. No se construyó imagen ni se verificó contenedor. Actualizar este documento cuando pueda ejecutarse `docker info` y una prueba de build/run real.

## Desarrollo con Cloudflare Tunnel

El cliente admite `.trycloudflare.com` en `apps/client/vite.config.ts` y escucha en todas las interfaces. `pnpm dev` utiliza esa configuración. Si ya había un servidor activo antes de añadir el archivo, reiniciarlo para que lea la configuración nueva.

En desarrollo, el cliente conecta las salas a `/game` en el mismo dominio y puerto de la página. Vite reenvía HTTP y WebSocket al servidor local de 2567 y retira el prefijo. Un túnel dirigido a 5173 transporta la página y las salas. El servidor admite orígenes HTTPS de subdominios de trycloudflare.com en su configuración predeterminada. `CLIENT_ORIGINS` permite sustituir esa lista, incluyendo el marcador `https://*.trycloudflare.com` cuando corresponda.

Ejecutar `pnpm dev` para mantener activos cliente y servidor. Para conectarse por el mismo túnel, dejar `VITE_GAME_SERVER_URL` vacío. Si esa variable tiene una dirección explícita, el cliente utiliza esa dirección. En producción se conserva la configuración de endpoint del servidor descrita arriba.
