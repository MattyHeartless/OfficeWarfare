import type { HuntHUD } from '../game/hunt-presentation';
import { useKeyNames } from './useBindings';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** Va fuera del HUD para que el cazador tampoco pueda mirar desde el menú de pausa. */
export function HuntBlind({ hunt, quiet }: { hunt: HuntHUD; quiet: boolean }) {
  if (hunt.phase !== 'hiding' || hunt.role !== 'hunter') return null;
  // Con el menú abierto basta tapar la vista; el texto se encimaría.
  return <div className="hunt-blind">{!quiet && <><strong data-testid="hunt-countdown">{hunt.seconds}</strong>No mires: se están escondiendo</>}</div>;
}

export function HuntOverlay({ hunt, freeCamera = false }: { hunt: HuntHUD; freeCamera?: boolean }) {
  const key = useKeyNames();
  const hidden = hunt.role === 'hidden';
  let title: string, detail: string;
  if (hunt.phase === 'waiting') {
    title = hunt.seconds ? `La ronda empieza en ${hunt.seconds} s` : 'Esperando a otra persona';
    detail = 'Mientras tanto puedes probar disfraces';
  } else if (hunt.phase === 'hiding') {
    title = hidden ? `¡Escóndete! ${hunt.seconds} s` : 'Te toca cazar';
    detail = hidden ? `Apunta a un objeto y pulsa ${key('transform')}` : 'Espera a que se escondan';
  } else if (hunt.phase === 'hunting') {
    title = `${clock(hunt.seconds)} · ${hunt.hiddenLeft} ${hunt.hiddenLeft === 1 ? 'persona escondida' : 'personas escondidas'}`;
    detail = hidden
      ? `${hunt.disguise ?? 'Sin disfraz'}${hunt.frozen ? ' · inmóvil' : ''} · vida ${hunt.health}/${hunt.maxHealth} · cambios ${hunt.changesLeft ?? 0}`
      : 'Encuentra a todas antes de que acabe el tiempo';
  } else if (hunt.winner === 'hidden') {
    const survivors = hunt.roster.filter((p) => p.role === 'hidden').map((p) => p.name);
    title = survivors.length === 1 ? `¡Gana ${survivors[0]}!` : '¡Ganan las presas!';
    detail = `Sin encontrar: ${survivors.join(', ')}`;
  } else {
    title = 'Ganan los cazadores';
    detail = hunt.lastFound ? `Quien más aguantó: ${hunt.lastFound}` : '';
  }
  if (hunt.phase === 'ended' && hunt.rounds > 0) detail += ` · ${hunt.round < hunt.rounds ? `siguiente ronda en ${hunt.seconds} s` : `resultados en ${hunt.seconds} s`}`;
  const round = hunt.rounds > 0 ? `Ronda ${hunt.round} de ${hunt.rounds} · ` : '';
  return <>
    <div className="hunt-banner" role="status" data-testid="hunt-banner"><strong>{title}</strong><small>{round}{detail} {hunt.phase !== 'waiting' && `· ${key('scores')}: puntos`}</small></div>
    {freeCamera ? <div className="hunt-hint" data-testid="hunt-hint">Cámara libre: tu objeto no se mueve · {key('jump')} sube, {key('crouch')} baja · {key('freeCamera')} vuelve</div>
      : hunt.hint && <div className="hunt-hint" data-testid="hunt-hint">{hunt.hint}{hidden && hunt.disguise ? ` · ${key('freeCamera')}: cámara libre` : ''}</div>}
    {!freeCamera && !hunt.hint && hidden && hunt.disguise && <div className="hunt-hint">{key('freeCamera')}: cámara libre</div>}
  </>;
}
