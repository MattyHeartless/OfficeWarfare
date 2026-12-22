import officeUrl from '../../../../assets/optimized/audio/oficina-ambiente.ogg?url';
import battleUrl from '../../../../assets/optimized/audio/breach-protocol.ogg?url';

/** Ambiente de oficina en el escritorio; canción movida tras «Iniciar partida». El volumen va por debajo de los efectos del juego. */
const tracks = { office: { url: officeUrl, volume: 0.5 }, battle: { url: battleUrl, volume: 0.29 } };
export type MenuTrack = keyof typeof tracks;
const fadeMs = 400;
// v3: el ambiente de oficina viene encendido. Lo guardado con la canción anterior se ignora.
const musicKey = 'ow.music-on.v3';

let current: HTMLAudioElement | null = null;
/** Encendido de inicio; si la persona lo apaga se recuerda para la próxima vez que abra el juego. */
export function isMusicMuted(): boolean {
  try { return localStorage.getItem(musicKey) === '0'; } catch { return false; }
}
/** Silenciar pausa el ambiente; volver a activarla la empieza desde el principio. */
export function setMusicMuted(muted: boolean) {
  try { localStorage.setItem(musicKey, muted ? '0' : '1'); } catch { /* sin almacenamiento: vale solo mientras esté abierta */ }
  if (!current) return;
  if (muted) { current.pause(); return; }
  current.currentTime = 0;
  void current.play().catch(() => undefined);
}

/**
 * Pone en bucle el sonido que toca en los menús. El navegador no deja sonar nada antes de que la persona toque la
 * pantalla o una tecla, así que si el primer intento falla se reintenta con el primer gesto.
 * Devuelve la función que la apaga con un fundido corto.
 */
export function startHomeMusic(track: MenuTrack): () => void {
  const { url, volume } = tracks[track];
  const audio = new Audio(url);
  audio.loop = true;
  audio.volume = volume;
  audio.preload = 'auto';
  current = audio;
  let stopped = false;
  const gestures = ['pointerdown', 'keydown', 'touchstart'] as const;
  const removeGestures = () => gestures.forEach(type => window.removeEventListener(type, tryPlay));
  function tryPlay() {
    if (stopped || isMusicMuted()) return;
    audio.play().then(removeGestures, () => undefined);
  }
  gestures.forEach(type => window.addEventListener(type, tryPlay, { passive: true }));
  tryPlay();
  return () => {
    stopped = true;
    if (current === audio) current = null;
    removeGestures();
    const start = performance.now();
    const fade = window.setInterval(() => {
      const left = 1 - (performance.now() - start) / fadeMs;
      if (left <= 0) { window.clearInterval(fade); audio.pause(); audio.removeAttribute('src'); audio.load(); return; }
      audio.volume = volume * left;
    }, 40);
  };
}
