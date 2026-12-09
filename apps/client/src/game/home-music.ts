import musicUrl from '../../../../assets/optimized/audio/home-theme.mp3?url';

/** Volumen de la música del menú: de fondo, por debajo de los efectos del juego. */
const menuVolume = 0.35;
const fadeMs = 400;
const mutedKey = 'ow.music-muted.v1';

let current: HTMLAudioElement | null = null;
/** Si la persona silenció la música se recuerda para la próxima vez que abra el juego. */
export function isMusicMuted(): boolean {
  try { return localStorage.getItem(mutedKey) === '1'; } catch { return false; }
}
/** Silenciar pausa la canción; volver a activarla la empieza desde el principio. */
export function setMusicMuted(muted: boolean) {
  try { localStorage.setItem(mutedKey, muted ? '1' : '0'); } catch { /* sin almacenamiento: vale solo mientras esté abierta */ }
  if (!current) return;
  if (muted) { current.pause(); return; }
  current.currentTime = 0;
  void current.play().catch(() => undefined);
}

/**
 * Pone la música del menú de inicio en bucle. El navegador no deja sonar nada antes de que la persona toque la
 * pantalla o una tecla, así que si el primer intento falla se reintenta con el primer gesto.
 * Devuelve la función que la apaga con un fundido corto.
 */
export function startHomeMusic(): () => void {
  const audio = new Audio(musicUrl);
  audio.loop = true;
  audio.volume = menuVolume;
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
      audio.volume = menuVolume * left;
    }, 40);
  };
}
