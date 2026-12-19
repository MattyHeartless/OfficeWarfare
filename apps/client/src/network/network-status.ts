import type { Connection } from './connection-quality';
import type { CharacterLook } from '@office/game-config/characters';
import type { ChatEntry, KickPoll, LobbyState, PayrollState } from '@office/protocol';
import type { WeaponId } from '@office/game-config';
import type { MapId } from '@office/game-config/maps';
export type ConnectionPhase = 'local' | 'connecting' | 'connected' | 'reconnecting' | 'disconnected';
export interface NetworkStatus {
  /** Color y ping del medidor; `null` fuera de una sala o antes del primer ping. */
  connection: Connection | null;
  phase: ConnectionPhase; roomId: string; sessionId: string; mapId?: MapId;
  players: { id: string; name: string; connected: boolean; bot?: boolean | undefined; appearance?: CharacterLook | undefined; points?: number | undefined; alive?: boolean; eliminations?: number; deaths?: number; owned?: WeaponId[] | undefined; loadout?: WeaponId[] | undefined }[];
  lobby?: LobbyState | undefined; payroll?: PayrollState | undefined; chat: ChatEntry[];
  /** Votación para expulsar en curso, el último aviso de cómo terminó una y si a ti te expulsaron. */
  kickPoll: KickPoll | null; kickNote: { text: string; at: number } | null; kickedOut: boolean; latencyMs: number | null;
  receivedBytesPerSecond: number; sentBytesPerSecond: number; corrections: number;
  serverTick: number; serverTickRate: number; serverSimulationMs: number;
}
export const localNetworkStatus = (): NetworkStatus => ({ phase: 'local', roomId: '', sessionId: '', players: [], chat: [], kickPoll: null, kickNote: null, kickedOut: false, latencyMs: null, connection: null, receivedBytesPerSecond: 0, sentBytesPerSecond: 0, corrections: 0, serverTick: 0, serverTickRate: 0, serverSimulationMs: 0 });
