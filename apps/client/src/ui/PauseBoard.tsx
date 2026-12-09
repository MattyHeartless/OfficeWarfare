import type { ReactNode } from 'react';
import '../pause-board.css';

/** Dibujos a marcador sobre la pizarra: grapadora, taza, clips, estrellas y garabatos. Solo decoran. */
function Doodles() {
  return <svg className="wb-doodles" viewBox="0 0 560 420" aria-hidden="true" fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.6">
    <g stroke="#2f6db5">
      <path d="M34 62c10-14 38-24 62-17l-4 13-52 8z" /><path d="M36 64l-2 11 54 4 4-18" /><path d="M100 40l12-6m-4 14l13-2m-9 12l11 4" />
    </g>
    <g stroke="#34394a" transform="translate(-46 -20)"><path d="M478 62h38v26c0 10-8 16-19 16s-19-6-19-16z" /><path d="M516 68c12 0 14 18-2 20" /><path d="M488 46c-5-7 5-9 0-17m14 17c-5-7 5-9 0-17" stroke="#8c94a3" /></g>
    <g stroke="#8c94a3" strokeWidth="2.4"><path d="M46 384v22c0 7 10 7 10 0v-26c0-9-14-9-14 0v22" /><path d="M512 382v22c0 7 10 7 10 0v-26c0-9-14-9-14 0v22" /></g>
    <g stroke="#34394a" strokeWidth="2.2"><path d="M100 398c6-8 10 4 16-4s10 4 16-4m-32 12c6-8 10 4 16-4" /></g>
    <g stroke="#2f8a55" strokeWidth="2.2"><path d="M236 400c14-12 28 8 40-4s22 6 34-2" /></g>
    <g stroke="#c8322f" strokeWidth="2.4"><path d="M392 396c8-12 12 6 20-6s12 6 20-6m-44 16c8-10 12 6 20-6" /></g>
  </svg>;
}

type IconName = 'stapler' | 'gear' | 'undo' | 'exit';
const iconPaths: Record<IconName, ReactNode> = {
  stapler: <><path d="M4 18c8-8 26-12 36-8l-2 8z" /><path d="M4 18l1 8h33l4-6" /><path d="M10 22h20" /></>,
  gear: <><circle cx="24" cy="18" r="6" /><path d="M24 4v6m0 16v6M10 18h6m16 0h6M14 8l4 4m12 12 4 4M34 8l-4 4M18 24l-4 4" /></>,
  undo: <><path d="M14 8 6 16l8 8" /><path d="M6 16h24a8 8 0 0 1 0 16h-8" /></>,
  exit: <><path d="M10 6h14v24H10z" /><path d="M18 18h22m-8-8 8 8-8 8" /></>,
};
/** Dibujito al final de cada botón, hecho con el mismo marcador del texto. */
export function WbIcon({ name }: { name: IconName }) {
  return <svg className="wb-icon" viewBox="0 0 48 36" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">{iconPaths[name]}</svg>;
}

/** Pantalla de pausa: una pizarra blanca con ruedas, marcadores en la bandeja y las opciones escritas a mano. */
export function PauseBoard({ children }: { children: ReactNode }) {
  return <section className="pause-menu whiteboard" aria-label="Menú de pausa">
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
      <filter id="wb-rough" x="-5%" y="-20%" width="110%" height="140%"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="4" result="noise" /><feDisplacementMap in="SourceGraphic" in2="noise" scale="3.2" /></filter>
    </svg>
    <div className="wb-frame">
      <div className="wb-surface">
        <Doodles />
        <div className="wb-urgent" aria-hidden="true">URGENT</div>
        <div className="wb-content">{children}</div>
      </div>
      <div className="wb-tray" aria-hidden="true"><i className="pen red" /><i className="pen blue" /><i className="pen green" /><i className="pen black" /><b className="eraser" /></div>
    </div>
    <div className="wb-legs" aria-hidden="true"><i /><i /></div>
  </section>;
}
