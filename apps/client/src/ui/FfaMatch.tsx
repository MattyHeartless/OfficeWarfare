import { networkConfig } from '@office/game-config';
import type { NetworkStatus } from '../network/network-status';

export function FfaMatch({ network, showScores, onAgain, onLeave }: { network: NetworkStatus; showScores: boolean; onAgain(): void; onLeave(): void }) {
  const lobby = network.lobby, ffa = lobby?.ffa;
  if (!lobby || !ffa || lobby.phase === 'lobby') return null;
  const seconds = Math.max(0, Math.ceil(((lobby.phase === 'playing' ? ffa.endsTick : ffa.deadlineTick) - network.serverTick) / networkConfig.simulationHz));
  const result = ffa.result;
  const rows = result?.ranking ?? [...network.players].map(p => ({ id: p.id, name: p.name, eliminations: p.eliminations ?? 0, deaths: p.deaths ?? 0 })).sort((a, b) => b.eliminations - a.eliminations || a.deaths - b.deaths);
  const table = <table><thead><tr><th>Lugar</th><th>Nombre</th><th>Eliminaciones</th><th>Muertes</th></tr></thead>
    <tbody>{rows.map(p => <tr key={p.id} className={p.id === network.sessionId ? 'is-me' : ''}><td>{1 + rows.filter(r => r.eliminations > p.eliminations).length}</td><td>{p.name}{p.id === network.sessionId && ' (tú)'}</td><td>{p.eliminations}</td><td>{p.deaths}</td></tr>)}</tbody></table>;
  if (lobby.phase === 'loading' || lobby.phase === 'countdown') return <div className="menu-backdrop ffa-backdrop"><section className="pause-menu ffa-card" aria-label="Preparando la partida">
    <h2>{lobby.phase === 'loading' ? 'Cargando el mapa…' : `La partida empieza en ${seconds}`}</h2>
    <p role="status">{lobby.phase === 'loading' ? `${ffa.loaded.filter(id => network.players.some(p => p.id === id && p.connected)).length}/${network.players.length} personas preparadas` : 'Todos contra todos · prepárate'}</p>
    <button type="button" className="text-button" onClick={onLeave}>Salir de la sala</button>
  </section></div>;
  if (lobby.phase === 'results' && result) {
    const winner = rows.find(p => p.id === result.winners[0]);
    const title = result.winners.length > 1 ? '¡Empate!' : winner ? `¡Gana ${winner.name}!` : 'Partida terminada';
    const reason = { limit: 'Se alcanzó el límite de eliminaciones.', time: 'Se terminó el tiempo.', players: 'No hay suficientes participantes para continuar.', loading: 'No todos pudieron cargar el mapa a tiempo.' }[result.reason];
    return <div className="menu-backdrop ffa-backdrop"><section className="ffa-results score-table ffa-card" aria-label="Resultados de Todos contra todos">
      <h2>{title}</h2><p>{reason}</p>{table}
      {lobby.host === network.sessionId ? <button type="button" className="primary" onClick={onAgain}>Volver a la sala de espera</button> : <p role="status">Esperando a quien administra la sala</p>}
      <button type="button" className="text-button" onClick={onLeave}>Salir de la sala</button>
    </section></div>;
  }
  const mine = rows.find(p => p.id === network.sessionId);
  return <><div className="ffa-clock" aria-label="Estado de la partida"><strong>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</strong><span>{mine?.eliminations ?? 0} / {ffa.settings.eliminationLimit} eliminaciones</span><small>Tab: ver marcador</small></div>
    {showScores && <section className="score-table" aria-label="Marcador de Todos contra todos"><h2>Todos contra todos</h2>{table}</section>}</>;
}
