import { randomInt } from 'node:crypto';
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { itemPrice, restrictLook, rollTanda, tandaConfig } from '@office/game-config/shop';
import { parseCharacterLook } from '@office/game-config/characters';
import { AccountStore, sessionDays } from './store.js';
import type { Account } from './store.js';
import { verifyGoogleToken } from './google.js';
import type { KeySource } from './google.js';

export interface ApiOptions { store: AccountStore; googleClientId: string | null; keys: KeySource; allowedOrigins?: readonly string[]; rooms?: () => Promise<unknown[]> }
const cookieName = 'ow_session';
/** Token de sesión dentro de una cabecera Cookie. */
export const sessionToken = (header: string | null | undefined) => header?.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1);
const maxBody = 16_384;

/** Solo letras, números, espacios, guion y guion bajo, máximo 20 (igual que al entrar a una sala). */
const cleanName = (value: unknown) => typeof value === 'string' ? value.replace(/[^\p{L}\p{N} _-]/gu, '').slice(0, 20).trim() : '';
/** Ajustes que se aceptan: solo valores simples y pocas claves. */
function cleanSettings(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length > 20 || entries.some(([key, v]) => key.length > 40 || !(typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))))) return null;
  return Object.fromEntries(entries);
}

const readCookie = (request: IncomingMessage) => sessionToken(request.headers.cookie);
function readJson(request: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let text = '';
    request.on('data', (chunk: Buffer) => { text += chunk.toString('utf8'); if (text.length > maxBody) { reject(new Error('Petición demasiado grande.')); request.destroy(); } });
    request.on('end', () => { try { const value = JSON.parse(text || '{}') as unknown; resolve(value && typeof value === 'object' ? value as Record<string, unknown> : {}); } catch { reject(new Error('JSON inválido.')); } });
    request.on('error', reject);
  });
}

/** API de cuentas bajo /api (el cliente llega por el proxy, así que la cookie es del mismo sitio). */
export function createAccountApi(options: ApiOptions) {
  const { store, googleClientId } = options;
  const send = (response: ServerResponse, status: number, body: unknown, cookie?: string) => {
    response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...(cookie ? { 'set-cookie': cookie } : {}) });
    response.end(JSON.stringify(body));
  };
  const cookie = (request: IncomingMessage, token: string, maxAge: number) =>
    `${cookieName}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${request.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}`;
  const state = (account: Account | null) => ({ googleClientId, account: account ? { name: account.name, coins: account.coins, freeSpins: store.freeSpins(account.id),
    weapons: store.purchases(account.id).filter((item) => !item.includes(':')), pieces: store.purchases(account.id).filter((item) => item.includes(':')) } : null, profile: account ? store.profile(account.id) : null });
  /** Solo el propio juego puede escribir: el origen debe ser el mismo sitio o uno permitido. */
  const trusted = (request: IncomingMessage) => {
    const origin = request.headers.origin;
    if (!origin || !request.headers['content-type']?.startsWith('application/json')) return false;
    let host = '';
    try { host = new URL(origin).host; } catch { return false; }
    return host === request.headers.host || !!options.allowedOrigins?.includes(origin);
  };

  return createServer((request, response) => {
    void (async () => {
      const path = (request.url ?? '').split('?')[0];
      const token = readCookie(request);
      if (request.method === 'GET' && path === '/api/session') return send(response, 200, state(store.accountFor(token)));
      // Lista de salas: datos públicos de las salas, sin cuentas ni identificadores de jugadores.
      if (request.method === 'GET' && path === '/api/rooms' && options.rooms) return send(response, 200, await options.rooms());
      if (request.method !== 'POST' && request.method !== 'PUT') return send(response, 404, { error: 'No existe.' });
      if (!trusted(request)) return send(response, 403, { error: 'Origen no permitido.' });
      const body = await readJson(request);
      if (request.method === 'POST' && path === '/api/auth/google') {
        if (!googleClientId) return send(response, 503, { error: 'El inicio con Google no está configurado en el servidor.' });
        try {
          const user = await verifyGoogleToken(String(body['credential'] ?? ''), googleClientId, options.keys);
          const account = store.signIn(user.sub, cleanName(user.name) || 'Godín');
          return send(response, 200, state(account), cookie(request, store.createSession(account.id), sessionDays * 86_400));
        } catch (error) {
          console.warn('Inicio de sesión rechazado.', error instanceof Error ? error.message : error);
          return send(response, 401, { error: 'Google no confirmó tu identidad. Intenta de nuevo.' });
        }
      }
      if (request.method === 'POST' && path === '/api/auth/logout') { store.endSession(token); return send(response, 200, state(null), cookie(request, '', 0)); }
      if (request.method === 'POST' && path === '/api/shop/buy') {
        const account = store.accountFor(token);
        if (!account) return send(response, 401, { error: 'Inicia sesión para comprar.' });
        // El precio lo pone el servidor: del cliente solo llega qué quiere.
        const item = String(body['item'] ?? ''), price = itemPrice(item);
        if (price === undefined) return send(response, 404, { error: 'Eso no está a la venta.' });
        const result = store.buy(account.id, item, price);
        if (result === 'poor') return send(response, 409, { error: 'No te alcanzan los clips.' });
        return send(response, 200, state(store.accountFor(token)));
      }
      if (request.method === 'POST' && path === '/api/tanda') {
        const account = store.accountFor(token);
        if (!account) return send(response, 401, { error: 'Inicia sesión para entrar a la Tanda.' });
        const prize = rollTanda(() => randomInt(2 ** 30) / 2 ** 30);
        const result = store.spin(account.id, prize, tandaConfig.cost, tandaConfig.duplicate);
        if (!result.ok) return send(response, 409, { error: 'No te alcanzan los clips para la Tanda.' });
        return send(response, 200, { ...state(store.accountFor(token)), prize: { ...prize, duplicate: result.duplicate, free: result.free } });
      }
      if (request.method === 'PUT' && path === '/api/profile') {
        const account = store.accountFor(token);
        if (!account) return send(response, 401, { error: 'Inicia sesión para guardar.' });
        const settings = cleanSettings(body['settings']);
        // Hasta 8 godines; si alguno viene mal, no se toca lo guardado.
        const list = Array.isArray(body['godines']) ? body['godines'] as { name?: unknown; look?: unknown }[] : null;
        if (list && list.length > 0 && list.length <= 8) {
          const godines = list.map((item) => ({ name: cleanName(item?.name), look: parseCharacterLook(item?.look) }));
          // Solo se guarda lo que la cuenta tiene: lo demás vuelve a la pieza básica.
          const owned = store.purchases(account.id);
          if (godines.every((g) => g.name && g.look)) store.saveCharacters(account.id, godines.map((g) => ({ name: g.name, look: restrictLook(g.look!, owned) })));
        }
        if (settings) store.saveSettings(account.id, settings);
        return send(response, 200, state(account));
      }
      return send(response, 404, { error: 'No existe.' });
    })().catch((error: unknown) => { console.error('Error en la API de cuentas.', error); if (!response.headersSent) send(response, 500, { error: 'Error del servidor.' }); });
  });
}
