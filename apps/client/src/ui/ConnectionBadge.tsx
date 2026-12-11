import type { Connection } from '../network/connection-quality';
import '../connection-badge.css';

const words = { good: 'Buena', fair: 'Regular', bad: 'Mala' } as const;
const bars = { good: 3, fair: 2, bad: 1 } as const;

/** Medidor de conexión: barras y color (verde, amarillo o rojo) con los milisegundos. */
export function ConnectionBadge({ connection }: { connection: Connection }) {
  const label = `Conexión ${words[connection.quality].toLowerCase()}, ${Math.round(connection.pingMs)} milisegundos`;
  return <div className={`connection-badge is-${connection.quality}`} role="status" aria-label={label} title={label}>
    <span aria-hidden="true">{[1, 2, 3].map((bar) => <i key={bar} className={bar <= bars[connection.quality] ? 'on' : ''} />)}</span>
    <b>{Math.round(connection.pingMs)} ms</b>
    <small>{words[connection.quality]}</small>
  </div>;
}
