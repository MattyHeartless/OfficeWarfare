import type { HuntHUD } from '../game/hunt-presentation';
import { useKeyNames } from './useBindings';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** Va fuera del HUD para que el cazador tampoco pueda mirar desde el menú de pausa. */
export function HuntBlind({ hunt, quiet }: { hunt: HuntHUD; quiet: boolean }) {
  if (hunt.phase !== 'hiding' || hunt.role !== 'hunter') return null;
  // Con el menú abierto basta tapar la vista; el texto se encimaría.
  return <div className="hunt-blind">{!quiet && <><strong data-testid="hunt-countdown">{hunt.seconds}</strong>No mires: se están escondiendo</>}</div>;
}

/** Teclas de quien se esconde, siempre a la vista. Las que aún no sirven (sin disfraz) salen apagadas. */
function PropControls({ hunt, freeCamera }: { hunt: HuntHUD; freeCamera: boolean }) {
  const key = useKeyNames();
  const disguised = !!hunt.disguise;
  const rows: { keys: string[]; label: string; off?: boolean; count?: number }[] = freeCamera ? [
    { keys: [key('jump')], label: 'Subir' },
    { keys: [key('crouch')], label: 'Bajar' },
    { keys: [key('sprint')], label: 'Ir más rápido' },
    { keys: [key('freeCamera')], label: 'Volver a tu objeto' }
  ] : [
    { keys: [key('transform')], label: 'Convertirte en objeto', off: hunt.changesLeft === 0, ...(hunt.changesLeft === null ? {} : { count: hunt.changesLeft }) },
    { keys: [key('clone')], label: 'Dejar un clon', off: !disguised || !hunt.clonesLeft, count: hunt.clonesLeft },
    { keys: [key('turnLeft'), key('turnRight')], label: 'Girar', off: !disguised },
    { keys: [key('freeze')], label: hunt.frozen ? 'Volver a moverte' : 'Quedarte inmóvil', off: !disguised },
    { keys: [key('revert')], label: 'Quitar disfraz', off: !disguised },
    { keys: [key('freeCamera')], label: 'Cámara libre', off: !disguised }
  ];
  return <aside className="prop-controls" aria-label="Controles del disfraz" data-testid="prop-controls">
    <header>{freeCamera ? 'Cámara libre' : hunt.disguise ?? 'Sin disfraz'}</header>
    <ul>{rows.map((row) => <li key={row.label} className={row.off ? 'is-off' : ''}>
      <span>{row.keys.map((name) => <kbd key={name}>{name}</kbd>)}</span>{row.label}{row.count !== undefined && <b>{row.count}</b>}
    </li>)}</ul>
    {freeCamera && <small>Tu objeto no se mueve</small>}
  </aside>;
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
    {hunt.marks.map((mark) => <div key={mark.id} className="whistle-direction" data-testid="whistle-direction" aria-hidden="true" data-angle={mark.angle}
      style={{ opacity: mark.opacity, transform: `translate(-50%, -50%) rotate(${mark.angle}deg)` }}><i /><span style={{ transform: `translateX(-50%) rotate(${-mark.angle}deg)` }}>📣</span></div>)}
    <div className="hunt-banner" role="status" data-testid="hunt-banner"><strong>{title}</strong><small>{round}{detail} {hunt.phase !== 'waiting' && `· ${key('scores')}: puntos`}</small>{hunt.whistle !== null && <span className={`hunt-whistle ${hunt.whistle <= 3 ? 'is-soon' : ''}`} data-testid="hunt-whistle">📣 {hidden ? 'Vas a sonar' : 'Próximo silbido'} en <b>{hunt.whistle}</b> s</span>}</div>
    {!freeCamera && hunt.hint && <div className="hunt-hint" data-testid="hunt-hint">{hunt.hint}</div>}
    {hidden && hunt.alive && hunt.phase !== 'ended' && <PropControls hunt={hunt} freeCamera={freeCamera} />}
  </>;
}
