import { useEffect, useRef, useState } from 'react';
import emblemUrl from '../../../../assets/optimized/ui/intro-emblem.jpg?url';
import '../intro-splash.css';

/** Contorno de la engrapadora dentro del emblema (coordenadas de la imagen de 1024 × 1024). */
const staplerOutline = '304,376 328,344 472,339 478,283 562,281 613,331 619,358 638,366 638,398 754,430 768,456 768,491 750,513 761,532 763,590 738,606 338,721 302,699 299,648 322,632 344,619 344,456 334,441 306,411';

/** Tiempo mínimo antes del acercamiento final: engrapadora sola, luego el fondo azul y una pausa para verlo. */
const minimumMs = 2900;
/** Si la oficina tarda en cargar, la portada no espera más que esto. */
const maximumMs = 6500;
const leaveMs = 900;

/**
 * Portada animada al abrir el juego: aparece la engrapadora, luego el fondo azul con los detalles de oficina
 * y al final la cámara se acerca hasta mostrar el menú principal. Un clic o una tecla la saltan.
 */
export function IntroSplash({ ready, onDone }: { ready: boolean; onDone(): void }) {
  const [elapsed, setElapsed] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    const minimum = window.setTimeout(() => setElapsed(true), minimumMs);
    const maximum = window.setTimeout(() => setTimedOut(true), maximumMs);
    return () => { window.clearTimeout(minimum); window.clearTimeout(maximum); };
  }, []);

  useEffect(() => { if ((elapsed && ready) || timedOut) setLeaving(true); }, [elapsed, ready, timedOut]);

  useEffect(() => {
    if (leaving) { const timer = window.setTimeout(() => done.current(), leaveMs); return () => window.clearTimeout(timer); }
    const skip = () => setLeaving(true);
    window.addEventListener('keydown', skip);
    return () => window.removeEventListener('keydown', skip);
  }, [leaving]);

  return <div className={`intro-splash${leaving ? ' is-leaving' : ''}`} data-testid="intro-splash" role="presentation" onPointerDown={() => setLeaving(true)}>
    <div className="intro-rays" />
    <div className="intro-stage">
      <div className="intro-glow" />
      <div className="intro-emblem">
        <svg viewBox="0 0 1024 1024" aria-hidden="true"><image href={emblemUrl} width="1024" height="1024" /></svg>
      </div>
      <div className="intro-stapler">
        <svg viewBox="0 0 1024 1024" aria-hidden="true">
          <defs>
            <filter id="intro-feather"><feGaussianBlur stdDeviation="2.5" /></filter>
            <mask id="intro-stapler-mask"><polygon points={staplerOutline} fill="#fff" filter="url(#intro-feather)" /></mask>
          </defs>
          <image href={emblemUrl} width="1024" height="1024" mask="url(#intro-stapler-mask)" />
        </svg>
      </div>
    </div>
    <p className="intro-skip">Clic o cualquier tecla para saltar</p>
  </div>;
}
