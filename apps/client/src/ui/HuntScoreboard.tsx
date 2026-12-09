import type { HuntHUD } from '../game/hunt-presentation';

/** Quién caza, quién se esconde y cuántos van encontrados. No muestra dónde están. */
export function HuntScoreboard({ hunt }: { hunt: HuntHUD }) {
  if (hunt.phase === 'waiting') return null;
  const group = (role: 'hunter' | 'hidden') => hunt.roster.filter((p) => p.role === role);
  return <aside className="scoreboard" aria-label="Participantes" data-testid="scoreboard">
    <p className="scoreboard-total">Encontrados <strong>{hunt.found} de {hunt.total}</strong></p>
    {(['hunter', 'hidden'] as const).map((role) => <div key={role}>
      <h3>{role === 'hunter' ? 'Cazadores' : 'Presas'} · {group(role).length}</h3>
      <ul>{group(role).map((player) => <li key={player.id} className={player.me ? 'is-me' : ''}>
        <span>{player.name}{player.me && ' (tú)'}</span>
        <small>{player.found ? 'encontrado' : ''}{role === 'hunter' && player.finds > 0 ? `${player.found ? ' · ' : ''}halló ${player.finds}` : ''}</small>
      </li>)}</ul>
    </div>)}
  </aside>;
}
