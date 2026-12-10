import { useEffect, useRef, useState } from 'react';
import { signInWithGoogle } from '../network/account';
import type { SessionState } from '../network/account';
import { OfficeLogo } from './HomeMenu';

interface GoogleId {
  initialize(options: { client_id: string; callback: (response: { credential: string }) => void }): void;
  renderButton(parent: HTMLElement, options: Record<string, unknown>): void;
}
declare global { interface Window { google?: { accounts: { id: GoogleId } } } }

/** El botón oficial de Google se carga de su servidor solo cuando hace falta. */
function loadGoogle(): Promise<GoogleId> {
  return new Promise((resolve, reject) => {
    if (window.google) { resolve(window.google.accounts.id); return; }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client'; script.async = true;
    script.onload = () => window.google ? resolve(window.google.accounts.id) : reject(new Error('Google no cargó.'));
    script.onerror = () => { script.remove(); reject(new Error('Google no cargó.')); };
    document.head.append(script);
  });
}

/** Entrada al juego: con Google (guarda tu progreso) o como invitado. Mismo papel, colores y botones que el menú. */
export function LoginScreen({ session, onSignedIn, onGuest }: { session: SessionState | null; onSignedIn(state: SessionState): void; onGuest(): void }) {
  const slot = useRef<HTMLDivElement>(null);
  const [error, setError] = useState('');
  const clientId = session?.googleClientId ?? null;
  const done = useRef(onSignedIn); done.current = onSignedIn;
  useEffect(() => {
    if (!clientId) return;
    let disposed = false;
    loadGoogle().then((google) => {
      if (disposed || !slot.current) return;
      google.initialize({ client_id: clientId, callback: ({ credential }) => {
        setError('');
        signInWithGoogle(credential).then((state) => done.current(state)).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : String(cause)));
      } });
      google.renderButton(slot.current, { theme: 'outline', size: 'large', shape: 'rectangular', text: 'signin_with', locale: 'es', width: Math.min(360, slot.current.clientWidth) });
    }).catch(() => { if (!disposed) setError('No se pudo cargar el botón de Google. Revisa tu conexión o entra como invitado.'); });
    return () => { disposed = true; };
  }, [clientId]);

  return <div className="office-login" role="dialog" aria-modal="true" aria-label="Iniciar sesión">
    <OfficeLogo />
    <div className="login-folder">
      <h2>Registra tu entrada</h2>
      <p>Con tu cuenta se guardan tu godín y tu configuración.</p>
      {clientId ? <div className="login-google" ref={slot} />
        : <p className="login-note">{session ? 'El inicio con Google todavía no está configurado en este servidor.' : 'El servidor de cuentas no responde.'}</p>}
      {error && <p className="login-note" role="alert">{error}</p>}
      <div className="login-divider"><span>o</span></div>
      <button type="button" className="office-button office-blue" onClick={onGuest}><span aria-hidden="true">☺</span>Entrar como invitado<b aria-hidden="true">↗</b></button>
      <small>Como invitado todo queda solo en este navegador.</small>
    </div>
  </div>;
}

/** Gafete arriba a la izquierda: quién está dentro, con salida o entrada. */
export function AccountChip({ name, coins, onClick }: { name: string | null; coins?: number | undefined; onClick(): void }) {
  return <button type="button" className="home-account" onClick={onClick} title={name ? 'Cerrar sesión' : 'Iniciar sesión'}>
    <span aria-hidden="true">{name ? '🪪' : '👤'}</span><small><b>{name ?? 'Invitado'}{name !== null && coins !== undefined && <em className="account-coins" title="Tus clips">📎 {coins}</em>}</b>{name ? 'Cerrar sesión' : 'Iniciar sesión'}</small>
  </button>;
}
