import { createServer, createConnection } from 'node:net';
import type { Socket } from 'node:net';
/** Proxy TCP de pruebas: demora bytes de HTTP/WS conservando su orden real. Nunca se publica. */
export class NetworkProxy {
  private readonly sockets = new Set<Socket>();
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();
  private server = createServer((client) => this.accept(client));
  private paused = false;
  private delayMs = 0;
  private jitterMs = 0;
  private phase = 0;
  upstreamBytes = 0;
  downstreamBytes = 0;
  constructor(private readonly targetPort: number, private readonly port: number) {}
  async listen() { await new Promise<void>((resolve, reject) => { this.server.once('error', reject); this.server.listen(this.port, '127.0.0.1', resolve); }); }
  setLatency(roundTripMs: number, jitterMs = 0) { this.delayMs = roundTripMs / 2; this.jitterMs = jitterMs / 2; }
  private accept(client: Socket) {
    if (this.paused) { client.destroy(); return; }
    const target = createConnection({ host: '127.0.0.1', port: this.targetPort });
    this.sockets.add(client); this.sockets.add(target);
    const forward = (from: Socket, to: Socket, upstream: boolean) => {
      let lastDelivery = 0;
      from.on('data', (data: Buffer) => {
        if (upstream) this.upstreamBytes += data.byteLength; else this.downstreamBytes += data.byteLength;
        const jitter = (++this.phase % 3 - 1) * this.jitterMs;
        const delivery = Math.max(lastDelivery, performance.now() + Math.max(0, this.delayMs + jitter)); lastDelivery = delivery;
        const timer = setTimeout(() => { this.timers.delete(timer); if (!to.destroyed) to.write(data); }, Math.max(0, delivery - performance.now()));
        this.timers.add(timer);
      });
      from.on('end', () => { if (!to.destroyed) { const timer = setTimeout(() => { this.timers.delete(timer); to.end(); }, Math.max(0, lastDelivery - performance.now()) + 1); this.timers.add(timer); } });
      from.on('error', () => to.destroy());
      from.on('close', () => { this.sockets.delete(from); to.destroy(); });
    };
    forward(client, target, true); forward(target, client, false);
  }
  cut() { this.paused = true; for (const socket of this.sockets) socket.destroy(); this.sockets.clear(); for (const timer of this.timers) clearTimeout(timer); this.timers.clear(); }
  resume() { this.paused = false; }
  async close() { this.cut(); await new Promise<void>((resolve, reject) => this.server.close((error) => error ? reject(error) : resolve())); }
}
