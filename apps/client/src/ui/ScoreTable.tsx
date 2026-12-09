import type { HuntHUD } from '../game/hunt-presentation';

/** Tabla que se ve mientras se mantiene Tab. */
export function ScoreTable({ hunt }: { hunt: HuntHUD }) {
  const rows = [...hunt.roster].sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
  return <section className="score-table" aria-label="Tabla de puntos" data-testid="score-table">
    <header><h2>Puntos</h2>{hunt.rounds > 0 && <span>Ronda {hunt.round} de {hunt.rounds}</span>}</header>
    <table><thead><tr><th>#</th><th>Nombre</th><th>Ahora es</th><th>Puntos</th></tr></thead>
      <tbody>{rows.map((p) => <tr key={p.id} className={p.me ? 'is-me' : ''}>
        <td>{1 + rows.filter((other) => other.points > p.points).length}</td>
        <td>{p.name}{p.me && ' (tú)'}</td>
        <td className={p.role}>{p.role === 'hunter' ? (p.found ? 'Cazador (lo encontraron)' : 'Cazador') : 'Presa'}</td>
        <td>{p.points}</td></tr>)}</tbody></table>
  </section>;
}
