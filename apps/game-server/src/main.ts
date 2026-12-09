import { createGameServer } from './server.js';
const port = Number(process.env['PORT'] ?? 2567);
const host = process.env['HOST'] ?? '127.0.0.1';
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT debe estar entre 1 y 65535.');
const origins = process.env['CLIENT_ORIGINS']?.split(',').map((value) => value.trim()).filter(Boolean);
// LOBBY=0 entra directo a jugar (pruebas automáticas de movimiento y combate).
const lobby = process.env['LOBBY'] !== '0';
const server = createGameServer(origins ? { allowedOrigins: origins, lobby } : { lobby });
await server.listen(port, host);
console.info(`Office Warfare: salas de recorrido disponibles en ${host}:${port}.`);
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => { void server.gracefullyShutdown(false).then(() => process.exit(0)).catch((error: unknown) => { console.error(error); process.exit(1); }); });
}
