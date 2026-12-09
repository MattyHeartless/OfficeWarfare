export type ConnectionPhase = 'local' | 'connecting' | 'connected' | 'reconnecting' | 'disconnected';
export interface NetworkStatus {
  phase: ConnectionPhase; roomId: string; sessionId: string;
  players: { id: string; name: string; connected: boolean }[]; latencyMs: number | null;
  receivedBytesPerSecond: number; sentBytesPerSecond: number; corrections: number;
  serverTick: number; serverTickRate: number; serverSimulationMs: number;
}
export const localNetworkStatus = (): NetworkStatus => ({ phase: 'local', roomId: '', sessionId: '', players: [], latencyMs: null, receivedBytesPerSecond: 0, sentBytesPerSecond: 0, corrections: 0, serverTick: 0, serverTickRate: 0, serverSimulationMs: 0 });
