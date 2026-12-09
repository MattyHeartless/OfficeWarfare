import type { HuntHUD } from '../game/hunt-presentation';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** Va fuera del HUD para que el cazador tampoco pueda mirar desde el menú de pausa. */
export function HuntBlind({ hunt, quiet }: { hunt: HuntHUD; quiet: boolean }) {
  if (hunt.phase !== 'hiding' || hunt.role !== 'hunter') return null;
  // Con el menú abierto basta tapar la vista; el texto se encimaría.
  return <div className="hunt-blind">{!quiet && <><strong data-testid="hunt-countdown">{hunt.seconds}</strong>No mires: se están escondiendo</>}</div>;
}

export function HuntOverlay({ hunt }: { hunt: HuntHUD }) {
  const hidden = hunt.role === 'hidden';
  let title: string, detail: string;
  if (hunt.phase === 'waiting') {
    title = hunt.seconds ? `La ronda empieza en ${hunt.seconds} s` : 'Esperando a otra persona';
    detail = 'Mientras tanto puedes probar disfraces';
  } else if (hunt.phase === 'hiding') {
    title = hidden ? `¡Escóndete! ${hunt.seconds} s` : 'Te toca cazar';
    detail = hidden ? 'Apunta a un objeto y pulsa F' : 'Espera a que se escondan';
  } else if (hunt.phase === 'hunting') {
    title = `${clock(hunt.seconds)} · ${hunt.hiddenLeft} ${hunt.hiddenLeft === 1 ? 'persona escondida' : 'personas escondidas'}`;
    detail = hidden
      ? `${hunt.disguise ?? 'Sin disfraz'}${hunt.frozen ? ' · inmóvil' : ''} · vida ${hunt.health}/${hunt.maxHealth} · cambios ${hunt.changesLeft ?? 0}`
      : 'Disparar a un objeto de verdad te quita vida';
  } else {
    title = hunt.winner === 'hunters' ? 'Ganan los cazadores' : 'Ganan los escondidos';
    detail = hunt.winner === 'hunters' && hunt.lastFound ? `Empleado del mes: ${hunt.lastFound}` : `Nueva ronda en ${hunt.seconds} s`;
  }
  return <>
    <div className="hunt-banner" role="status" data-testid="hunt-banner"><strong>{title}</strong><small>{detail}</small></div>
    {hunt.hint && <div className="hunt-hint" data-testid="hunt-hint">{hunt.hint}</div>}
  </>;
}
