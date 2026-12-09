import { inputSchema } from '@office/protocol';
import type { PlayerInput } from '@office/protocol';
import { networkConfig, roomConfig } from '@office/game-config';
export class InputGate {
  private queue: PlayerInput[] = [];
  private windowStart = 0;
  private count = 0;
  lastSequence = -1;
  rejected = 0;
  invalid = 0;
  receive(payload: unknown, nowMs: number): 'accepted' | 'invalid' | 'duplicate' | 'rate-limited' {
    if (nowMs - this.windowStart >= 1000) { this.count = 0; this.windowStart = nowMs; }
    if (++this.count > networkConfig.maxMessagesPerSecond) { this.rejected++; return 'rate-limited'; }
    const parsed = inputSchema.safeParse(payload);
    if (!parsed.success) { this.rejected++; this.invalid++; return 'invalid'; }
    if (parsed.data.sequence <= this.lastSequence) { this.rejected++; return 'duplicate'; }
    this.lastSequence = parsed.data.sequence;
    if (this.queue.length >= roomConfig.maxInputQueue) { this.queue.shift(); this.rejected++; }
    this.queue.push(parsed.data); return 'accepted';
  }
  next(): PlayerInput | undefined { return this.queue.shift(); }
  clear() { this.queue = []; }
  get size() { return this.queue.length; }
}
