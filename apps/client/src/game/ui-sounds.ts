import clickUrl from '../../../../assets/optimized/audio/ui-click.wav?url';
import startUrl from '../../../../assets/optimized/audio/ui-start.wav?url';
import page1Url from '../../../../assets/optimized/audio/ui-page-1.wav?url';
import page2Url from '../../../../assets/optimized/audio/ui-page-2.wav?url';
import tandaClacUrl from '../../../../assets/optimized/audio/tanda-clac.wav?url';
import tandaPrizeUrl from '../../../../assets/optimized/audio/tanda-premio.wav?url';
import tandaNothingUrl from '../../../../assets/optimized/audio/tanda-nada.wav?url';
import tandaEpicUrl from '../../../../assets/optimized/audio/tanda-legendario.wav?url';
import tandaMusicUrl from '../../../../assets/optimized/audio/tanda-musica.wav?url';

/** click = botón normal · start = botones principales (iniciar, elegir modo) · tanda* = la ruleta. */
export type UiSound = 'click' | 'start' | 'page1' | 'page2' | 'tandaClac' | 'tandaPrize' | 'tandaNothing' | 'tandaEpic' | 'tandaMusic';
const urls: Record<UiSound, string> = { click: clickUrl, start: startUrl, page1: page1Url, page2: page2Url, tandaClac: tandaClacUrl, tandaPrize: tandaPrizeUrl, tandaNothing: tandaNothingUrl, tandaEpic: tandaEpicUrl, tandaMusic: tandaMusicUrl };

let context: AudioContext | null = null;
const bytes = new Map<UiSound, ArrayBuffer>();
const buffers = new Map<UiSound, AudioBuffer>();
let preloading: Promise<void> | null = null;

/** Baja los archivos para que el primer botón ya suene sin esperar. */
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

/** Devuelve cómo callarlo antes de que termine. */
export function playUiSound(kind: UiSound): () => void {
  const audio = unlock();
  const buffer = buffers.get(kind);
  if (!audio || !buffer || audio.state !== 'running') return () => undefined;
  const source = audio.createBufferSource();
  source.buffer = buffer;
  source.connect(audio.destination);
  source.start();
  return () => source.stop();
}

/** Volumen del sonido a lo largo del tiempo (0 a 1, un valor cada `step` segundos), para animar a su ritmo. */
export function soundLevels(kind: UiSound, step = 0.05): { levels: number[]; step: number } {
  const buffer = buffers.get(kind);
  if (!buffer) return { levels: Array<number>(Math.round(2 / step)).fill(0.5), step };
  const data = buffer.getChannelData(0), size = Math.floor(buffer.sampleRate * step);
  const levels = Array.from({ length: Math.ceil(data.length / size) }, (_, index) => {
    let sum = 0;
    for (let i = index * size; i < Math.min(data.length, (index + 1) * size); i++) sum += data[i]! ** 2;
    return Math.sqrt(sum / size);
  });
  const peak = Math.max(...levels, 0.001);
  return { levels: levels.map((level) => level / peak), step };
}

/** Sonido en bucle. Devuelve cómo cambiar su velocidad y cómo apagarlo (con un desvanecido corto). */
export function loopUiSound(kind: UiSound, volume = 1) {
  const audio = unlock();
  const buffer = buffers.get(kind);
  if (!audio || !buffer) return { rate: (_value: number) => undefined, stop: () => undefined };
  const source = audio.createBufferSource(), gain = audio.createGain();
  source.buffer = buffer; source.loop = true;
  gain.gain.value = volume;
  source.connect(gain).connect(audio.destination);
  source.start();
  return {
    rate: (value: number) => { source.playbackRate.value = value; },
    stop: () => { gain.gain.setTargetAtTime(0, audio.currentTime, 0.08); source.stop(audio.currentTime + 0.4); }
  };
}

/** Todo lo que se puede pulsar en la interfaz: botones, pestañas, tarjetas, desplegables y casillas. */
const controls = 'button, summary, select, [role="button"], [role="tab"], input[type="checkbox"], input[type="radio"], a[href]';
/** Los botones grandes que meten a la partida o guardan suenan distinto. */
const mainControls = '.office-gold, .office-mode, .primary, .click-to-play';

const controlOf = (target: EventTarget | null) => {
  const control = target instanceof Element ? target.closest(controls) : null;
  return control && !control.matches(':disabled, [aria-disabled="true"]') ? control : null;
};

/**
 * Pone los sonidos a toda la interfaz de una vez: cualquier botón nuevo suena sin tocar su componente.
 * Se escucha en la fase de captura para que suene aunque el botón desaparezca al pulsarlo.
 */
export function installUiSounds() {
  void preloadUiSounds();
  let pageTurns = 0;
  document.addEventListener('click', (event) => {
    const control = controlOf(event.target);
    // `data-silent`: el botón pone su propio sonido.
    if (!control || document.pointerLockElement || control.matches('[data-silent]')) return;
    // Cambiar de pestaña en el creador de personaje suena a hoja que pasa (se alternan las dos grabaciones).
    playUiSound(control.matches('[data-tab]') ? (pageTurns++ % 2 ? 'page2' : 'page1') : control.matches(mainControls) ? 'start' : 'click');
  }, true);
  document.addEventListener('change', (event) => { if (event.target instanceof HTMLSelectElement) playUiSound('click'); }, true);
}
