import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { generateKeyPairSync, sign } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { AccountStore } from '../../apps/game-server/src/accounts/store';
import { createAccountApi } from '../../apps/game-server/src/accounts/api';
import { verifyGoogleToken } from '../../apps/game-server/src/accounts/google';
import { defaultCharacterLook } from '@office/game-config/characters';

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const keys = async () => publicKey.export({ format: 'jwk' });
const clientId = 'juego.apps.googleusercontent.com';
const token = (claims: Record<string, unknown> = {}, key = privateKey) => {
  const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const data = `${part({ alg: 'RS256', kid: 'k' })}.${part({ iss: 'https://accounts.google.com', aud: clientId, sub: '123', given_name: 'Ana', exp: Date.now() / 1000 + 600, ...claims })}`;
  return `${data}.${sign('RSA-SHA256', Buffer.from(data), key).toString('base64url')}`;
};

describe('cuentas', () => {
  const store = new AccountStore(':memory:');
  const api = createAccountApi({ store, googleClientId: clientId, keys });
  let url = '';
  beforeAll(async () => { await new Promise<void>((done) => api.listen(0, '127.0.0.1', done)); url = `http://127.0.0.1:${(api.address() as AddressInfo).port}`; });
  afterAll(() => { api.close(); store.close(); });
  const post = (path: string, body: unknown, headers: Record<string, string> = {}, method = 'POST') =>
    fetch(url + path, { method, body: JSON.stringify(body), headers: { 'content-type': 'application/json', origin: url, ...headers } });

  it('rechaza tokens de otra aplicación, vencidos o mal firmados', async () => {
    const other = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
    for (const bad of [token({ aud: 'otra' }), token({ exp: 1 }), token({ iss: 'x' }), token({}, other), 'a.b']) await expect(verifyGoogleToken(bad, clientId, keys)).rejects.toThrow();
    await expect(verifyGoogleToken(token(), clientId, keys)).resolves.toEqual({ sub: '123', name: 'Ana' });
  });
  it('inicia sesión, guarda personaje y configuración, y cierra sesión', async () => {
    expect((await post('/api/auth/google', { credential: 'falso' })).status).toBe(401);
    const login = await post('/api/auth/google', { credential: token() });
    expect(login.status).toBe(200);
    const cookie = login.headers.get('set-cookie')!;
    expect(cookie).toContain('HttpOnly');
    const session = { cookie: cookie.split(';')[0]! };
    await post('/api/profile', { godines: [{ name: 'Anita', look: defaultCharacterLook }, { name: 'Jefa', look: defaultCharacterLook }], settings: { sensitivity: 2, musicMuted: true } }, session, 'PUT');
    const state = await (await fetch(`${url}/api/session`, { headers: session })).json() as { account: { name: string }; profile: { characters: { name: string }[]; settings: Record<string, unknown> } };
    expect(state.account.name).toBe('Ana');
    expect(state.profile.characters.map((c) => c.name)).toEqual(['Anita', 'Jefa']);
    expect(state.profile.settings).toEqual({ sensitivity: 2, musicMuted: true });
    await post('/api/auth/logout', {}, session);
    expect(((await (await fetch(`${url}/api/session`, { headers: session })).json()) as { account: unknown }).account).toBeNull();
  });
  it('no guarda sin sesión ni acepta peticiones de otro sitio', async () => {
    expect((await post('/api/profile', {}, {}, 'PUT')).status).toBe(401);
    expect((await post('/api/auth/google', { credential: token() }, { origin: 'https://malo.example' })).status).toBe(403);
  });
});
