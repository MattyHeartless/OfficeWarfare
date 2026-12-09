# ADR-011 · Salas de desarrollo a través del túnel del cliente

## Contexto

El túnel de Cloudflare publica el puerto 5173. El cliente calculaba el servidor de salas con el dominio público y el puerto 2567, que el túnel no publicaba. El proceso de partidas también estaba detenido.

## Decisión

Durante desarrollo, el endpoint predeterminado usa /game en el mismo origen de la página. Vite reenvía las peticiones HTTP y los cambios a WebSocket a 127.0.0.1:2567 y retira el prefijo. El servidor comprueba el origen original de la conexión y permite subdominios HTTPS de trycloudflare.com en su lista predeterminada.

VITE_GAME_SERVER_URL conserva prioridad cuando se proporciona. CLIENT_ORIGINS sustituye la lista predeterminada y permite incluir el marcador https://*.trycloudflare.com. La selección automática de /game corresponde al servidor de desarrollo.

## Consecuencias

Un túnel al cliente permite entrar a salas mientras el servidor de partidas esté activo. La comprobación verifica dos clientes, movimiento y reconexión. El endpoint de producción conserva su comportamiento previo y su configuración de despliegue.
