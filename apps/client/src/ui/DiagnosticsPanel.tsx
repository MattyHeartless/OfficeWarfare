import { useEffect, useRef, useState } from 'react';
import { fpsConfig } from '@office/game-config';
import type { Diagnostics } from '../game/performance-monitor';
import '../diagnostics-panel.css';

interface Props { open: boolean; onToggle(): void; diagnostics: Diagnostics | null; inRoom: boolean; roomLatencyMs: number | null }

/** Memoria del juego; solo Chrome y Edge la dicen. */
const usedMemory = () => (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize;

/** Parte de un cuadro (a 60 por segundo) que ocupa un trabajo de `ms`. */
const share = (ms: number) => `${ms.toFixed(1)} ms · ${Math.round(ms * fpsConfig.maxRenderFps / 10)} %`;

/**
 * Botón de diagnóstico (también con F3, porque jugando el mouse está capturado). Un navegador no puede ver el uso total
 * del equipo: CPU y gráfica son lo que el juego tarda en cada cuadro, y la RAM es la del propio juego.
 */
export function DiagnosticsPanel({ open, onToggle, diagnostics, inRoom, roomLatencyMs }: Props) {
  const toggle = useRef(onToggle);
  toggle.current = onToggle;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.code === 'F3' && !event.repeat) { event.preventDefault(); toggle.current(); } };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  // Fuera de una sala se mide la respuesta del servidor con una petición corta.
  const [serverMs, setServerMs] = useState<number | null>(null);
  useEffect(() => {
    if (!open || inRoom) return;
    let stopped = false;
    const ping = async () => {
      const start = performance.now();
      const ok = await fetch('/api/rooms', { cache: 'no-store' }).then((response) => response.ok, () => false);
      if (!stopped) setServerMs(ok ? performance.now() - start : null);
    };
    void ping();
    const timer = window.setInterval(() => { void ping(); }, 2000);
    return () => { stopped = true; window.clearInterval(timer); };
  }, [open, inRoom]);

  const latency = inRoom ? roomLatencyMs : serverMs;
  const memory = open ? usedMemory() : undefined;
  return <aside className="stats" aria-label="Diagnóstico">
    {open && <dl className="stats-panel">
      <dt>FPS</dt><dd>{diagnostics ? Math.round(diagnostics.fps) : '—'}</dd>
      <dt>Latencia con el servidor</dt><dd>{latency === null ? 'sin respuesta' : `${Math.round(latency)} ms`}</dd>
      <dt>CPU del juego</dt><dd>{diagnostics ? share(diagnostics.cpuMs) : '—'}</dd>
      <dt>Gráfica (GPU)</dt><dd>{diagnostics?.gpuMs == null ? 'no disponible' : share(diagnostics.gpuMs)}</dd>
      <dt>RAM del juego</dt><dd>{memory === undefined ? 'no disponible' : `${Math.round(memory / 1048576)} MB`}</dd>
    </dl>}
    <button type="button" aria-expanded={open} title="Diagnóstico (F3)" onClick={(event) => { event.currentTarget.blur(); onToggle(); }}>📊 Diagnóstico</button>
  </aside>;
}
