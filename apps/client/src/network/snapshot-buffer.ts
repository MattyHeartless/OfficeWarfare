import { networkConfig, roomConfig } from '@office/game-config';
import type { ArenaPlayer, ArenaSnapshot } from '@office/protocol';
const interpolateAngle = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
const tickMs = 1000 / networkConfig.simulationHz;
const snapshotMs = 1000 / networkConfig.snapshotHz;
/** Cuántos envíos recientes se miran para saber qué tan irregular está llegando todo (unos 3 s). */
const jitterWindow = 45;
/**
 * Dibuja a los demás un poco en el pasado. El reloj de dibujo avanza parejo (no salta según cuándo
 * llega cada envío), el colchón crece solo cuando la conexión viene a tirones y, si un envío se
 * atrasa, cada quien sigue un instante en la dirección que llevaba.
 */
export class SnapshotBuffer {
  private snapshots: ArenaSnapshot[] = [];
  /** Para cada envío reciente: hora de llegada menos hora del servidor. El menor es el que llegó sin atraso. */
  private arrivals: number[] = [];
  /** Se dibuja el momento del servidor `now - shift`. */
  private shift = 0;
  private wanted = 0;
  private sampledAt: number | null = null;
  push(snapshot: ArenaSnapshot, now: number) {
    if (snapshot.tick <= (this.snapshots.at(-1)?.tick ?? -1)) return;
    const first = this.snapshots.length === 0;
    this.snapshots.push(snapshot);
    if (this.snapshots.length > roomConfig.snapshotBufferSize) this.snapshots.shift();
    this.arrivals.push(now - snapshot.tick * tickMs);
    if (this.arrivals.length > jitterWindow) this.arrivals.shift();
    const fastest = Math.min(...this.arrivals);
    const lateness = this.arrivals.map((value) => value - fastest).sort((a, b) => a - b)[Math.floor((this.arrivals.length - 1) * 0.95)] ?? 0;
    const delay = Math.max(networkConfig.interpolationMs, Math.min(networkConfig.maxInterpolationMs, snapshotMs + lateness + 10));
    this.wanted = fastest + delay;
    if (first) this.shift = this.wanted;
  }
  /** Acerca el reloj al colchón deseado poco a poco, para que nadie brinque al cambiarlo. */
  private advance(now: number) {
    const elapsed = this.sampledAt === null ? 0 : Math.max(0, now - this.sampledAt);
    this.sampledAt = now;
    const gap = this.wanted - this.shift;
    if (Math.abs(gap) > 500) { this.shift = this.wanted; return; }
    const step = elapsed * (gap > 0 ? 0.2 : 0.05);
    this.shift += Math.max(-step, Math.min(step, gap));
  }
  /** Colchón que pide la conexión ahora, en milisegundos; también lo usa el medidor de conexión. */
  get delayMs() { return this.arrivals.length ? this.wanted - Math.min(...this.arrivals) : networkConfig.interpolationMs; }
  sample(now: number): ArenaPlayer[] {
    const latest = this.snapshots.at(-1);
    if (!latest) return [];
    this.advance(now);
    const target = (now - this.shift) / tickMs;
    if (target > latest.tick) return this.coast(target - latest.tick);
    const next = this.snapshots.find((snapshot) => snapshot.tick >= target) ?? latest;
    const previous = [...this.snapshots].reverse().find((snapshot) => snapshot.tick <= target) ?? this.snapshots[0] ?? next;
    const alpha = Math.max(0, Math.min(1, (target - previous.tick) / Math.max(1, next.tick - previous.tick)));
    return next.players.map((player) => {
      const before = previous.players.find((p) => p.id === player.id);
      if (!before) return structuredClone(player);
      const a = before.state.position, b = player.state.position;
      return { ...player, yaw: interpolateAngle(before.yaw, player.yaw, alpha), pitch: before.pitch + (player.pitch - before.pitch) * alpha,
        state: { ...player.state, position: { x: a.x + (b.x - a.x) * alpha, y: a.y + (b.y - a.y) * alpha, z: a.z + (b.z - a.z) * alpha } } };
    });
  }
  /** El envío siguiente aún no llega: seguir en horizontal por poco tiempo y luego esperar. */
  private coast(aheadTicks: number): ArenaPlayer[] {
    const latest = this.snapshots.at(-1)!, previous = this.snapshots.at(-2);
    const ahead = Math.min(aheadTicks, networkConfig.extrapolationMs / tickMs);
    return latest.players.map((player) => {
      const before = previous?.players.find((p) => p.id === player.id);
      if (!before || !player.combat.alive) return structuredClone(player);
      const a = before.state.position, b = player.state.position, ticks = latest.tick - previous!.tick;
      const x = (b.x - a.x) / ticks, z = (b.z - a.z) / ticks;
      // Un salto enorme es una reaparición, no movimiento: ahí no se adivina nada.
      if (Math.hypot(x, z) * networkConfig.simulationHz > 20) return structuredClone(player);
      return { ...player, state: { ...player.state, position: { x: b.x + x * ahead, y: b.y, z: b.z + z * ahead } } };
    });
  }
  clear() { this.snapshots = []; this.arrivals = []; this.sampledAt = null; }
}
