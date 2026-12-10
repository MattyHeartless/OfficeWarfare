import { useEffect, useRef, useState } from 'react';
import { weaponCategory, weaponPrices, weaponSlots, weaponStats } from '@office/game-config';
import { buyItem } from '../network/account';
import type { SessionState } from '../network/account';
import './character-creator.css';
import { weaponNames, weaponPreview } from '../assets/weapon-previews';
import { PieceShop, usePieceImages } from './PieceShop';
import { Tanda } from './Tanda';

const tabs = [['armas', 'Armas'], ['ropa', 'Lockers'], ['tanda', 'La Tanda']] as const;

/** Tesorería: aquí se gastan los clips. El servidor cobra y entrega; esta pantalla solo lo pide. */
export function Treasury({ session, onBought, onLogin, onClose }: { session: SessionState | null; onBought(state: SessionState): void; onLogin(): void; onClose(): void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<(typeof tabs)[number][0]>('armas');
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const { images, studio } = usePieceImages();
  const account = session?.account ?? null;
  useEffect(() => { const element = dialog.current; element?.showModal(); return () => element?.close(); }, []);

  function buy(item: string, name: string) {
    if (confirming !== item) { setConfirming(item); setMessage(''); return; }
    setBusy(true);
    buyItem(item).then((state) => { onBought(state); setMessage(`¡${name} es tuyo!`); })
      .catch((error: unknown) => setMessage(error instanceof Error ? error.message : 'No se pudo comprar.'))
      .finally(() => { setBusy(false); setConfirming(null); });
  }

  return <dialog className="character-creator treasury" ref={dialog} aria-labelledby="treasury-title" onCancel={onClose}>
    {studio}
    <div className="treasury-layout">
      <header className="character-top">
        <button type="button" className="character-close" onClick={onClose} autoFocus>← Volver al menú</button>
        <h1 id="treasury-title"><span>La</span> <span>Tesorería</span></h1>
        <p className="treasury-balance">{account ? <>📎 <b>{account.coins}</b><small>tus clips</small></> : <small>Modo invitado</small>}</p>
      </header>
      <div className="character-categories treasury-tabs" role="group" aria-label="Secciones">
        {tabs.map(([id, label], index) => <button key={id} type="button" data-tab={['cabeza', 'piernas', 'accesorio'][index]} aria-pressed={tab === id}
          onClick={() => { setTab(id); setConfirming(null); setMessage(''); }}>{label}{id === 'tanda' && !!account?.freeSpins && ' 🎁'}</button>)}
      </div>
      <div className="character-card">
        <div className="character-options">
          {!account && <p className="treasury-guest">Los invitados juegan con todo, pero no ganan clips.{' '}
            <button type="button" className="character-secondary" onClick={onLogin}>Iniciar sesión</button></p>}
          {tab === 'armas' && <>
            <div className="character-pieces treasury-items">
              {weaponSlots.map((id) => {
                const price = weaponPrices[id], owned = price === undefined || !!account?.weapons.includes(id);
                const short = account && price !== undefined ? price - account.coins : 0;
                return <article key={id} className={`treasury-item${owned && account ? ' is-owned' : ''}`}>
                  <img src={weaponPreview(id)} alt="" />
                  <strong>{weaponNames[id]}</strong>
                  <small>{weaponCategory(id) === 'melee' ? 'Golpe' : 'A distancia'} · daño {weaponStats[id].damage}</small>
                  {price === undefined ? <em>De cajón</em>
                    : owned ? <em>Comprada ✓</em>
                    : <button type="button" className="treasury-buy" disabled={!account || busy || short > 0} onClick={() => buy(id, weaponNames[id])}>
                      {confirming === id ? '¿Seguro? Pagar' : `📎 ${price}`}</button>}
                  {!owned && short > 0 && <small>Te faltan {short}</small>}
                </article>;
              })}
            </div>
            <p className="treasury-note">La taza viene contigo y el garrafón se recoge en el mapa. En la práctica puedes probar todo.</p>
          </>}
          {tab === 'ropa' && <PieceShop images={images} owned={account?.pieces ?? null} coins={account?.coins ?? 0} busy={busy} confirming={confirming} onBuy={buy} />}
          {tab === 'tanda' && <Tanda session={session} images={images} onChange={onBought} />}
        </div>
      </div>
      <p className="treasury-message" role="status">{message}</p>
    </div>
  </dialog>;
}
