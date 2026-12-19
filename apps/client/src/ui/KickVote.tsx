import { useBindings } from './useBindings';
import { keyLabel, normalizeCode } from '../game/key-bindings';
import { useEffect, useState } from 'react';
import type { NetworkStatus } from '../network/network-status';

/** Quien creó la sala es quien propone expulsar; el servidor lo comprueba otra vez. */
export const isRoomHost = (network: NetworkStatus) => !!network.lobby && network.lobby.host === network.sessionId && network.phase === 'connected';

/**
 * La votación para expulsar: la ven todos. Quien puede votar elige Sí o No (o las teclas Y y N);
 * a quien van a votar le avisa que se está votando. El conteo y el resultado los pone el servidor.
 */
export function KickVote({ network, onVote }: { network: NetworkStatus; onVote(yes: boolean): void }) {
  const bindings = useBindings();
  const poll = network.kickPoll, me = network.sessionId;
  const isTarget = poll?.targetId === me, voted = !!poll && poll.voted.includes(me), canVote = !!poll && !isTarget && !voted;
  const [note, setNote] = useState<string | null>(null);
  const noteAt = network.kickNote?.at;
  useEffect(() => {
    if (!network.kickNote) return;
    setNote(network.kickNote.text);
    const timer = setTimeout(() => setNote(null), 5000);
    return () => clearTimeout(timer);
  }, [noteAt]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!canVote) return;
    const key = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      const code = normalizeCode(event.code);
      if (code === bindings.voteYes) onVote(true); else if (code === bindings.voteNo) onVote(false);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [canVote, onVote, bindings]);
  return <>
    {poll && <section className="kick-vote" role="alertdialog" aria-label="Votación para expulsar" data-testid="kick-vote">
      <h3>{isTarget ? 'Están votando para expulsarte' : `¿Expulsar a ${poll.targetName}?`}</h3>
      <p>{isTarget ? `${poll.byName} lo propuso.` : `Lo propone ${poll.byName}.`} Sí {poll.yes} · No {poll.no} · Se necesitan {poll.needed} · {poll.seconds} s</p>
      {canVote && <div className="kick-buttons">
        <button type="button" className="kick-yes" onClick={() => onVote(true)}>Sí <kbd>{keyLabel(bindings.voteYes)}</kbd></button>
        <button type="button" className="kick-no" onClick={() => onVote(false)}>No <kbd>{keyLabel(bindings.voteNo)}</kbd></button>
      </div>}
      {voted && !isTarget && <p className="kick-voted" role="status">Tu voto ya quedó.</p>}
    </section>}
    {note && <div className="kick-note" role="status" data-testid="kick-note">{note}</div>}
  </>;
}

/** Dentro de la partida: lista de quienes se pueden proponer para expulsar (solo para quien creó la sala). */
export function KickList({ network, onStart, onBack }: { network: NetworkStatus; onStart(id: string): void; onBack(): void }) {
  const others = network.players.filter((player) => player.id !== network.sessionId && player.connected && !player.bot);
  return <>
    <h2>Expulsar</h2>
    <p className="connection-status">{network.kickPoll ? 'Ya hay una votación en curso.' : 'Elige a quién proponer. Los demás votan y decide la mayoría.'}</p>
    {others.length === 0 && <p className="connection-status">No hay nadie más en la sala.</p>}
    {others.map((player) => <button key={player.id} type="button" className="secondary wb-btn wb-red" disabled={!!network.kickPoll}
      onClick={() => { onStart(player.id); onBack(); }}>{player.name}</button>)}
    <button type="button" className="secondary wb-btn wb-blue" onClick={onBack}>Volver</button>
  </>;
}
