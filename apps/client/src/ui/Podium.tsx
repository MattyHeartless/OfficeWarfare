import { useEffect, useRef, useState } from 'react';
import { defaultCharacterLook } from '@office/game-config/characters';
import type { createLobbyPreview } from '../game/lobby-preview';
import type { NetworkStatus } from '../network/network-status';

const heights = [0.35, 0.65, 0.2]; // segundo, primero, tercero

export function Podium({ network, onAgain, onLeave }: { network: NetworkStatus; onAgain(): void; onLeave(): void }) {
  const host = useRef<HTMLDivElement>(null);
  const preview = useRef<Awaited<ReturnType<typeof createLobbyPreview>> | null>(null);
  const [loaded, setLoaded] = useState(false);

  const ranking = [...network.players].sort((a, b) => (b.points ?? 0) - (a.points ?? 0) || a.name.localeCompare(b.name));
  const place = (points: number) => 1 + ranking.filter((p) => (p.points ?? 0) > points).length;
  const steps = [ranking[1], ranking[0], ranking[2]];

  useEffect(() => {
    const surface = host.current;
    if (!surface) return;
    let disposed = false;
    void import('../game/lobby-preview').then(async ({ createLobbyPreview }) => {
      const view = await createLobbyPreview(surface, heights);
      if (disposed) { view.dispose(); return; }
      preview.current = view; setLoaded(true);
    }).catch((error: unknown) => console.error('No se pudo mostrar el podio.', error));
    return () => { disposed = true; preview.current?.dispose(); preview.current = null; };
  }, []);

  const looks = JSON.stringify(steps.map((p) => p && [p.id, p.appearance]));
  useEffect(() => {
    if (loaded) preview.current?.show(steps.map((p) => p ? { id: p.id, look: p.appearance ?? defaultCharacterLook } : null));
  }, [loaded, looks]); // eslint-disable-line react-hooks/exhaustive-deps

  const isHost = network.lobby?.host === network.sessionId;
  return <section className="lobby podium" aria-label="Resultados finales">
    <header><div><p className="eyebrow">FIN DE LA PARTIDA</p><h2>{ranking[0] ? `¡Gana ${ranking[0].name}!` : 'Resultados'}</h2></div></header>
    <div className="lobby-stage">
      <div ref={host} className="lobby-view" />
      <ul className="lobby-members" style={{ ['--lobby-column' as string]: '33.333%' }}>
        {steps.map((player, index) => <li key={player?.id ?? `vacio-${index}`}>
          {player && <><em>{place(player.points ?? 0)}º lugar</em><strong>{player.name}{player.id === network.sessionId && ' (tú)'}</strong><small>{player.points ?? 0} puntos</small></>}
        </li>)}
      </ul>
    </div>
    <footer>
      <button type="button" className="text-button" onClick={onLeave}>Salir de la sala</button>
      <p className="podium-rest">{ranking.slice(3).map((p) => `${place(p.points ?? 0)}º ${p.name} · ${p.points ?? 0}`).join('   ')}</p>
      {isHost
        ? <button type="button" className="primary" onClick={onAgain}>Volver a la sala de espera <span>↻</span></button>
        : <p role="status">Esperando a quien creó la sala</p>}
    </footer>
  </section>;
}
