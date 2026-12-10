import { createPublicKey, verify } from 'node:crypto';
import type { JsonWebKey } from 'node:crypto';

export interface GoogleUser { sub: string; name: string }
export type KeySource = (kid: string) => Promise<JsonWebKey | undefined>;

/** Llaves públicas de Google, en caché una hora; si llega un `kid` desconocido se vuelven a pedir. */
export function googleKeys(): KeySource {
  let keys = new Map<string, JsonWebKey>(), fetchedAt = 0;
  return async (kid) => {
    const age = Date.now() - fetchedAt;
    if (age > 3_600_000 || (!keys.has(kid) && age > 60_000)) {
      const response = await fetch('https://www.googleapis.com/oauth2/v3/certs');
      if (!response.ok) throw new Error('No se pudieron obtener las llaves de Google.');
      const body = await response.json() as { keys: (JsonWebKey & { kid: string })[] };
      keys = new Map(body.keys.map((key) => [key.kid, key])); fetchedAt = Date.now();
    }
    return keys.get(kid);
  };
}

const decode = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) as Record<string, unknown>;

/** Comprueba el "ID token" que entrega el botón de Google: firma, que sea para este juego y que no haya vencido. */
export async function verifyGoogleToken(token: string, clientId: string, keys: KeySource, now = Date.now()): Promise<GoogleUser> {
  const [head, body, signature, extra] = token.split('.');
  if (!head || !body || !signature || extra !== undefined) throw new Error('Token con formato inválido.');
  const header = decode(head), claims = decode(body);
  if (header['alg'] !== 'RS256' || typeof header['kid'] !== 'string') throw new Error('Algoritmo no admitido.');
  const jwk = await keys(header['kid']);
  if (!jwk) throw new Error('Llave desconocida.');
  if (!verify('RSA-SHA256', Buffer.from(`${head}.${body}`), createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(signature, 'base64url'))) throw new Error('Firma inválida.');
  if (claims['iss'] !== 'accounts.google.com' && claims['iss'] !== 'https://accounts.google.com') throw new Error('Emisor inválido.');
  if (claims['aud'] !== clientId) throw new Error('El token es de otra aplicación.');
  if (typeof claims['exp'] !== 'number' || claims['exp'] * 1000 <= now) throw new Error('Token vencido.');
  if (typeof claims['sub'] !== 'string' || !claims['sub']) throw new Error('Token sin usuario.');
  const name = typeof claims['given_name'] === 'string' ? claims['given_name'] : typeof claims['name'] === 'string' ? claims['name'] : '';
  return { sub: claims['sub'], name };
}
