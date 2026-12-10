import { fileURLToPath } from 'node:url';
import { createGameServer } from './server.js';
import { AccountStore } from './accounts/store.js';
import { createAccountApi } from './accounts/api.js';
import { googleKeys } from './accounts/google.js';
import { listRooms } from './rooms.js';
// El .env de la raíz es opcional (ahí va GOOGLE_CLIENT_ID).
try { process.loadEnvFile(fileURLToPath(new URL('../../../.env', import.meta.url))); } catch { /* sin .env */ }
const port = Number(process.env['PORT'] ?? 2567);
const host = process.env['HOST'] ?? '127.0.0.1';
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT debe estar entre 1 y 65535.');
const origins = process.env['CLIENT_ORIGINS']?.split(',').map((value) => value.trim()).filter(Boolean);
// LOBBY=0 entra directo a jugar (pruebas automáticas de movimiento y combate).
const lobby = process.env['LOBBY'] !== '0';
// Cuentas: base de datos local (la usan las salas para dar monedas y la API de inicio de sesión).
const store = new AccountStore(process.env['OW_DB'] || fileURLToPath(new URL('../../../data/office-warfare.db', import.meta.url)));
const server = createGameServer(origins ? { allowedOrigins: origins, lobby, accounts: store } : { lobby, accounts: store });
await server.listen(port, host);
console.info(`Office Warfare: salas de recorrido disponibles en ${host}:${port}.`);
// API de cuentas. Si no puede abrir su puerto, el juego sigue disponible para invitados.
const apiPort = Number(process.env['API_PORT'] ?? 2575);
const googleClientId = process.env['GOOGLE_CLIENT_ID']?.trim() || null;
const api = createAccountApi({ store, googleClientId, keys: googleKeys(), rooms: listRooms, ...(origins ? { allowedOrigins: origins } : {}) });
api.on('error', (error) => console.error('La API de cuentas no pudo iniciar; solo se podrá jugar como invitado.', error.message));
api.listen(apiPort, host, () => console.info(`Cuentas en ${host}:${apiPort}. Google: ${googleClientId ? 'configurado' : 'sin configurar (falta GOOGLE_CLIENT_ID)'}.`));
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => { void server.gracefullyShutdown(false).then(() => process.exit(0)).catch((error: unknown) => { console.error(error); process.exit(1); }); });
}
