import type { PayrollState } from '@office/protocol';
import { networkConfig } from '@office/game-config';
import { payrollConfig } from '@office/game-config/payroll';
import songUrl from '../../../../assets/optimized/effects/nomina/cancion.wav?url';

/**
 * La canción de Omino-Pal: suena entera mientras canta (se puede correr) y se corta cuando se voltea. Cada vuelta dura menos, así que se
 * reproduce más rápido (y más chillona). El servidor manda cuánto dura cada canción; aquí solo se ajusta la velocidad a eso.
 */
export class PayrollSong {
  private readonly audio = new Audio(songUrl);
  private key = '';
  constructor() { this.audio.preservesPitch = false; this.audio.volume = 0.9; this.audio.preload = 'auto'; }
  /** `playing`: la partida está en curso (no sala de espera ni resultados). */
  update(state: PayrollState | undefined, playing: boolean) {
    if (!state || !playing || state.closing || state.phase !== 'singing') { this.key = ''; if (!this.audio.paused) this.audio.pause(); return; }
    const key = `${state.cycle}:${state.phaseTick}`;
    if (key === this.key) return;
    this.key = key;
    const seconds = state.songTicks / networkConfig.simulationHz;
    this.audio.playbackRate = Math.min(4, Math.max(0.5, payrollConfig.songAudioSeconds / seconds));
    this.audio.currentTime = 0;
    // Sin un clic reciente el navegador puede negarse; no pasa nada, la partida sigue sin canción.
    void this.audio.play().catch(() => undefined);
  }
  dispose() { this.audio.pause(); this.audio.removeAttribute('src'); this.audio.load(); }
}
