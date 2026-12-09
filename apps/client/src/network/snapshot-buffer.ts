import { networkConfig, roomConfig } from '@office/game-config';
import type { ArenaPlayer, ArenaSnapshot } from '@office/protocol';
const interpolateAngle = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
export class SnapshotBuffer {
  private snapshots: ArenaSnapshot[] = [];
  private receivedAt = 0;
  push(snapshot: ArenaSnapshot, now: number) {
    if (snapshot.tick <= (this.snapshots.at(-1)?.tick ?? -1)) return;
    this.snapshots.push(snapshot); this.receivedAt = now;
    if (this.snapshots.length > roomConfig.snapshotBufferSize) this.snapshots.shift();
  }
  sample(now: number): ArenaPlayer[] {
    const latest = this.snapshots.at(-1);
    if (!latest) return [];
    const target = latest.tick + ((now - this.receivedAt - networkConfig.interpolationMs) * networkConfig.simulationHz / 1000);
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
  clear() { this.snapshots = []; }
}
