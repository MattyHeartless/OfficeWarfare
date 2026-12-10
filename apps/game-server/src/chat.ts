import { chatConfig } from '@office/game-config';

// Caracteres de control y de dirección de texto (los que pueden voltear o esconder lo escrito).
const hidden = new RegExp('[\\p{Cc}\\u2028\\u2029\\u202A-\\u202E\\u2066-\\u2069]', 'gu');

/** Quita esos caracteres y deja un solo espacio entre palabras. Si no queda nada, devuelve null. */
export function cleanChat(text: string): string | null {
  const clean = text.replace(hidden, ' ').replace(/\s+/g, ' ').trim();
  return clean || null;
}

/** Deja escribir unos pocos mensajes seguidos y luego uno cada `minIntervalMs`. */
export class ChatLimiter {
  private tokens: number = chatConfig.burst;
  private last: number | null = null;
  allow(now: number): boolean {
    if (this.last !== null) this.tokens = Math.min(chatConfig.burst, this.tokens + (now - this.last) / chatConfig.minIntervalMs);
    this.last = now;
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }
}
