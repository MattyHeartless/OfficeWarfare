import { networkConfig } from '@office/game-config';
import { ffaConfig } from '@office/game-config/ffa';
import { blastConfig } from '@office/game-config/payroll';
import { obstaculoConfig } from '@office/game-config/nomina-obstaculos';
import type { NetworkStatus } from '../network/network-status';
import { useKeyNames } from './useBindings';

/** Título del aviso cuando cae alguien (singular) o varios a la vez (plural). */
const despedido = [['¡Despedido!', '¡Despedidos!'], ['¡Despedido sin finiquito!', '¡Despedidos sin finiquito!'], ['¡Firmó su despido!', '¡Firmaron su despido!']] as const;

export function FfaMatch({ network, showScores, onAgain, onLeave }: { network: NetworkStatus; showScores: boolean; onAgain(): void; onLeave(): void }) {
  const empujar = useKeyNames()('interact');
  const lobby = network.lobby, ffa = lobby?.ffa;
  if (!lobby || !ffa || lobby.phase === 'lobby') return null;
  const seconds = Math.max(0, Math.ceil(((lobby.phase === 'playing' ? ffa.endsTick : ffa.deadlineTick) - network.serverTick) / networkConfig.simulationHz));
  const result = ffa.result, payroll = ffa.settings.mapId === 'nomina';
  const rows = result?.ranking ?? [...network.players].map(p => ({ id: p.id, name: p.name, eliminations: p.eliminations ?? 0, deaths: p.deaths ?? 0 })).sort((a, b) => b.eliminations - a.eliminations || a.deaths - b.deaths);
  const table = <table><thead><tr><th>Lugar</th><th>Nombre</th><th>Eliminaciones</th><th>Muertes</th></tr></thead>
    <tbody>{rows.map(p => <tr key={p.id} className={p.id === network.sessionId ? 'is-me' : ''}><td>{1 + rows.filter(r => r.eliminations > p.eliminations).length}</td><td>{p.name}{p.id === network.sessionId && ' (tú)'}</td><td>{p.eliminations}</td><td>{p.deaths}</td></tr>)}</tbody></table>;
  if (payroll && lobby.phase === 'results' && result) {
    const mine = result.ranking.find(p => p.id === network.sessionId), winner = result.ranking.find(p => p.id === result.winners[0]);
    return <div className="menu-backdrop ffa-backdrop"><section className="ffa-results score-table ffa-card" aria-label="Resultados de Corre por tu nómina">
      <h2>{!winner ? 'Nadie sobrevivió' : winner.id === network.sessionId ? '¡Ganaste! Eres el último en pie' : `Ganó ${winner.name}`}</h2>
      <p>{!winner ? 'Todos cayeron en la misma ronda.' : mine && mine.id !== winner.id ? `Tú caíste en la ronda ${mine.round ?? 1}.` : 'Sobrevivió todas las rondas.'}</p>
      <table><thead><tr><th>Lugar</th><th>Nombre</th><th>Resultado</th></tr></thead><tbody>{result.ranking.map(p => <tr key={p.id} className={p.id === network.sessionId ? 'is-me' : ''}>
        <td>{p.order}</td><td>{p.name}{p.id === network.sessionId && ' (tú)'}</td><td>{p.crossed ? 'Último en pie' : `Cayó en la ronda ${p.round ?? 1}`}</td></tr>)}</tbody></table>
      {lobby.host === network.sessionId ? <button type="button" className="primary" onClick={onAgain}>Volver a la sala de espera</button> : <p role="status">Esperando a quien administra la sala</p>}
      <button type="button" className="text-button" onClick={onLeave}>Salir de la sala</button>
    </section></div>;
  }
  // «Corre por tu nómina»: antes del conteo de 3 s se explican las reglas en pocas líneas.
  if (payroll && lobby.phase === 'countdown' && seconds > ffaConfig.countdownSeconds) return <div className="menu-backdrop ffa-backdrop"><section className="pause-menu ffa-card payroll-briefing" aria-label="Cómo se juega">
    <h2>Corre por tu nómina</h2>
    <p className="briefing-sub">Memo urgente: la quincena está en la meta y no se va a cobrar sola.</p>
    <ol>
      <li><b>Corre a la meta</b> mientras Omino-Pal canta de espaldas.</li>
      <li>Cuando <b>se voltea, congélate</b>. Ni un paso ni la cámara: el francotirador no perdona ni los «es que ya iba llegando».</li>
      <li><b>Cuidado:</b> algunos objetos <b>explotan</b> si pasas cerca, y a otros corredores los puedes <b>empujar con {empujar}</b>.</li>
      <li>Shift corre, pero se acaba el aire. <b>Gana el último que quede en pie.</b></li>
    </ol>
    <p role="status">El conteo empieza en {seconds - ffaConfig.countdownSeconds} s</p>
  </section></div>;
  if (lobby.phase === 'loading' || lobby.phase === 'countdown') return <div className="menu-backdrop ffa-backdrop"><section className="pause-menu ffa-card" aria-label="Preparando la partida">
    <h2>{lobby.phase === 'loading' ? 'Cargando el mapa…' : `La partida empieza en ${seconds}`}</h2>
    <p role="status">{lobby.phase === 'loading' ? `${ffa.loaded.filter(id => network.players.some(p => p.id === id && p.connected)).length}/${network.players.filter(p => !p.bot).length} personas preparadas` : payroll ? 'Corre por tu nómina · prepárate' : 'Todos contra todos · prepárate'}</p>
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
  if (payroll) {
    const state = network.payroll, me = network.players.find(p => p.id === network.sessionId), crossed = !!state?.crossed.includes(network.sessionId);
    const out = me?.alive === false;
    const intermission = state?.phase === 'intermission';
    const next = intermission && state ? Math.max(0, Math.ceil((state.phaseEndsTick - network.serverTick) / networkConfig.simulationHz)) : 0;
    // Todos a quienes los francotiradores acaban de eliminar (el servidor los conserva unos segundos).
    const eliminated = (state?.shots ?? []).map(shot => network.players.find(p => p.id === shot.id)?.name).filter((name): name is string => !!name);
    const message = intermission ? '¡HORA DEL CAFÉ!' : out ? '¡DESPEDIDO!' : crossed ? '¡CHECASTE TARJETA!' : state?.closing ? '¡SE ACABÓ EL HORARIO!' : state?.phase === 'watching' ? '¡FINGE QUE TRABAJAS!' : state?.phase === 'returning' ? '¡YA SE VOLTEÓ!' : '¡A CORRER!';
    const tone = intermission ? 'is-safe' : out || state?.phase === 'watching' || state?.closing ? 'is-stop' : crossed ? 'is-safe' : 'is-go';
    const living = network.players.filter(p => p.alive !== false).length;
    // El título del aviso de eliminados cambia según el último disparo (estable mientras se ve).
    const lastShot = state?.shots.at(-1), variant = lastShot ? [...lastShot.id].reduce((n, c) => n + c.charCodeAt(0), lastShot.tick) % despedido.length : 0;
    // 0 = ya cruzó la meta, 1 = sigue corriendo, 2 = despedido.
    const status = (p: { id: string; alive?: boolean }) => state?.crossed.includes(p.id) && p.alive !== false ? 0 : p.alive === false ? 2 : 1;
    // Un objeto explotó cerca de ti: unos segundos caminas solo.
    const stunned = (state?.blasts ?? []).some(b => b.id === network.sessionId && network.serverTick - b.tick < blastConfig.stunSeconds * networkConfig.simulationHz)
      || (state?.hits ?? []).some(h => h.id === network.sessionId && network.serverTick - h.tick < obstaculoConfig.stunSeconds * networkConfig.simulationHz);
    const struck = (state?.hits ?? []).some(h => h.id === network.sessionId && network.serverTick - h.tick < obstaculoConfig.stunSeconds * networkConfig.simulationHz);
    // Empujones recientes que te tocan, de quien empuja o de quien lo recibe.
    const pushNote = [...(state?.pushes ?? [])].reverse().map(p => p.to === network.sessionId ? `${network.players.find(o => o.id === p.by)?.name ?? 'Alguien'} te empujó` : p.by === network.sessionId ? `Empujaste a ${network.players.find(o => o.id === p.to)?.name ?? 'alguien'}` : '').find(text => text);
    return <><div className="ffa-clock payroll-clock" aria-label="Estado de la partida"><strong>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</strong><span>{living} {living === 1 ? 'sigue' : 'siguen'} en pie · {state?.crossed.length ?? 0} en la meta</span></div>
      {showScores && <section className="score-table payroll-roster" aria-label="Lista de jugadores"><h2>La plantilla</h2>
        <ul>{[...network.players].sort((a, b) => status(a) - status(b) || a.name.localeCompare(b.name)).map(p => <li key={p.id} className={`${status(p) === 2 ? 'is-out' : ''} ${p.id === network.sessionId ? 'is-me' : ''}`}><span>{p.name}{p.id === network.sessionId ? ' (tú)' : ''}{p.bot ? ' · bot' : ''}</span><b>{['En la meta', 'En pie', 'Despedido'][status(p)]}</b></li>)}</ul></section>}
      <div className={`payroll-banner ${tone}`} role="status" aria-live="assertive">{message}<small>{intermission ? (living > 1 ? `Quedan ${living}. Seguimos en ${next} s` : '') : out ? 'Miras con cámara libre' : `${state?.closing ? 'Omino-Pal ordena disparar' : state?.phase === 'watching' ? 'Omino-Pal te vigila' : state?.phase === 'returning' ? 'Omino-Pal se dio la vuelta' : 'Omino-Pal canta de espaldas'}`}</small></div>
      {stunned && !out && <div className="blast-vignette" aria-hidden="true" />}
      {stunned && !out && <p className="payroll-push payroll-blast" role="status" aria-live="assertive">{struck ? '¡Te llevó por delante! Estás aturdido' : '¡Algo explotó! Estás aturdido'}</p>}
      {pushNote && !out && !stunned && <p className="payroll-push" role="status" aria-live="polite">{pushNote}</p>}
      {eliminated.length > 0 && <div className="payroll-eliminated" role="status" aria-live="polite"><strong>{eliminated.length === 1 ? despedido[variant]![0] : `${despedido[variant]![1]}${eliminated.length > 1 ? ` (${eliminated.length})` : ''}`}</strong>
        <ul>{eliminated.length > 10 && <li className="payroll-more">y {eliminated.length - 10} antes</li>}{eliminated.slice(-10).map(name => <li key={name} className="payroll-name">{name}</li>)}</ul></div>}</>;
  }
  return <><div className="ffa-clock" aria-label="Estado de la partida"><strong>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</strong><span>{mine?.eliminations ?? 0} / {ffa.settings.eliminationLimit} eliminaciones</span><small>Tab: ver marcador</small></div>
    {showScores && <section className="score-table" aria-label="Marcador de Todos contra todos"><h2>Todos contra todos</h2>{table}</section>}</>;
}
