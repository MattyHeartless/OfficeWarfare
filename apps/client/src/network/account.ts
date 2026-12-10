import type { Prize } from '@office/game-config/shop';
import { defaultViewSettings } from '@office/game-config';
import type { ViewSettings } from '@office/game-config';
import { parseCharacterLook, playerNameStorageKey, readPlayerName, cleanPlayerName } from '../assets/character-catalog';
import { readRoster, writeRoster } from '../assets/godin-roster';
import { isMusicMuted, setMusicMuted } from '../game/home-music';

export interface SessionState {
  googleClientId: string | null;
  account: { name: string; coins: number; weapons: string[]; pieces: string[]; freeSpins: number } | null;
  profile: { characters: { name: string; look: unknown }[]; settings: Record<string, unknown> } | null;
}
const viewKey = 'ow.view.v1';
const guestKey = 'ow.guest.v1';
let signedIn = false;

/** Ajustes de vista guardados en este navegador, completados con los de fábrica. */
export function readViewSettings(): ViewSettings {
  const settings: Record<string, unknown> = { ...defaultViewSettings };
  try {
    const stored = JSON.parse(localStorage.getItem(viewKey) ?? '{}') as Record<string, unknown>;
    for (const key of Object.keys(settings)) if (typeof stored[key] === typeof settings[key]) settings[key] = stored[key];
  } catch { /* valores de fábrica */ }
  return settings as unknown as ViewSettings;
}
export function storeViewSettings(settings: ViewSettings) {
  try { localStorage.setItem(viewKey, JSON.stringify(settings)); } catch { /* sin almacenamiento */ }
}

/** "Entrar como invitado" vale mientras la pestaña siga abierta. */
export const isGuest = () => { try { return sessionStorage.getItem(guestKey) === '1'; } catch { return false; } };
export const setGuest = (guest: boolean) => { try { if (guest) sessionStorage.setItem(guestKey, '1'); else sessionStorage.removeItem(guestKey); } catch { /* sin almacenamiento */ } };

async function request(path: string, method = 'GET', body?: unknown): Promise<SessionState> {
  const response = await fetch(path, { method, ...(body === undefined ? {} : { body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }) });
  const data = await response.json().catch(() => null) as (SessionState & { error?: string }) | null;
  if (!response.ok || !data) throw new Error(data?.error ?? 'El servidor de cuentas no responde.');
  signedIn = !!data.account;
  return data;
}

/** Lo que dice la cuenta manda en este navegador; si la cuenta es nueva, se queda con lo que ya había aquí y lo sube. */
function applyProfile(state: SessionState) {
  if (!state.account) return;
  const settings = state.profile?.settings ?? {};
  const godines = (state.profile?.characters ?? []).flatMap((item) => { const look = parseCharacterLook(item.look); return look ? [{ name: cleanPlayerName(item.name), look }] : []; });
  try {
    if (godines.length) writeRoster({ active: Number(settings['activeGodin']) || 0, list: godines });
    else if (!readPlayerName()) localStorage.setItem(playerNameStorageKey, cleanPlayerName(state.account.name));
  } catch { /* sin almacenamiento */ }
  if (Object.keys(settings).length) {
    storeViewSettings({ ...readViewSettings(), ...settings } as ViewSettings);
    if (typeof settings['musicMuted'] === 'boolean') setMusicMuted(settings['musicMuted']);
  }
  if (!godines.length || !Object.keys(settings).length) syncProfile();
}

export async function loadSession() { const state = await request('/api/session'); applyProfile(state); return state; }
export async function signInWithGoogle(credential: string) { const state = await request('/api/auth/google', 'POST', { credential }); setGuest(false); applyProfile(state); return state; }
export const buyItem = (item: string): Promise<SessionState> => request('/api/shop/buy', 'POST', { item });
export const spinTanda = () => request('/api/tanda', 'POST', {}) as Promise<SessionState & { prize: Prize & { duplicate: boolean; free: boolean } }>;
export async function signOut() { const state = await request('/api/auth/logout', 'POST', {}); setGuest(false); return state; }

let pending = 0;
/** Sube personaje y configuración (si hay sesión). Agrupa cambios seguidos, como mover un control. */
export function syncProfile() {
  if (!signedIn) return;
  window.clearTimeout(pending);
  pending = window.setTimeout(() => {
    const roster = readRoster();
    request('/api/profile', 'PUT', { ...(roster.list.length ? { godines: roster.list } : {}), settings: { ...readViewSettings(), musicMuted: isMusicMuted(), activeGodin: roster.active } })
      .catch((error: unknown) => console.warn('No se pudo guardar en la cuenta.', error));
  }, 600);
}
