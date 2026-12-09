import hoverUrl from '../../../../assets/optimized/audio/ui-hover.wav?url';
import clickUrl from '../../../../assets/optimized/audio/ui-click.wav?url';
import startUrl from '../../../../assets/optimized/audio/ui-start.wav?url';

/** hover = pasar el mouse por un botón · click = botón normal · start = botones principales (iniciar, elegir modo). */
export type UiSound = 'hover' | 'click' | 'start';
const urls: Record<UiSound, string> = { hover: hoverUrl, click: clickUrl, start: startUrl };
const minGapMs: Record<UiSound, number> = { hover: 70, click: 0, start: 0 };

let context: AudioContext | null = null;
const bytes = new Map<UiSound, ArrayBuffer>();
const buffers = new Map<UiSound, AudioBuffer>();
const lastPlayed = new Map<UiSound, number>();
let preloading: Promise<void> | null = null;

/** Baja los archivos (pesan unos 180 KB en total) para que el primer botón ya suene sin esperar. */
export function preloadUiSounds(): Promise<void> {
  if (!preloading) for (const type of ['pointerdown', 'keydown', 'touchstart'] as const) window.addEventListener(type, unlock, { once: true, capture: true, passive: true });
  preloading ??= Promise.all((Object.keys(urls) as UiSound[]).map(async (kind) => {
    const response = await fetch(urls[kind]);
    if (response.ok) bytes.set(kind, await response.arrayBuffer());
  })).then(() => undefined, () => undefined);
  return preloading;
}

/** El navegador solo deja sonar tras un toque o tecla: aquí se crea y activa el audio con ese primer gesto. */
function unlock() {
  if (!context) {
    try { context = new AudioContext(); } catch { return null; }
    const ready = context;
    void preloadUiSounds().then(() => Promise.all([...bytes].map(async ([kind, data]) => {
      try { buffers.set(kind, await ready.decodeAudioData(data.slice(0))); } catch { /* sin este sonido, el botón queda mudo */ }
    })));
  }
  if (context.state === 'suspended') void context.resume().catch(() => undefined);
  return context;
}

export function playUiSound(kind: UiSound) {
  const audio = unlock();
  const buffer = buffers.get(kind);
  if (!audio || !buffer || audio.state !== 'running') return;
  const now = performance.now();
  if (now - (lastPlayed.get(kind) ?? -Infinity) < minGapMs[kind]) return;
  lastPlayed.set(kind, now);
  const source = audio.createBufferSource();
  source.buffer = buffer;
  source.connect(audio.destination);
  source.start();
}
