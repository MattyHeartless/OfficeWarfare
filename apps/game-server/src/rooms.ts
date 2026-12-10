import { matchMaker } from '@colyseus/core';
import { roomInfoSchema } from '@office/protocol';
import type { RoomInfo } from '@office/protocol';
import { roomConfig } from '@office/game-config';

/** Lo que cada sala publica de sí misma para la lista (lo escribe `ArenaRoom`). */
export interface RoomListing { name: string; host: string; mode: 'ffa' | 'prop-hunt'; mapId: string; phase: string }

interface Cached { roomId: string; clients: number; maxClients: number; locked?: boolean; private?: boolean; metadata?: unknown }

/**
 * Una sala se puede unir si hay lugar y no está bloqueada. En Todos contra todos, además, solo antes de empezar
 * (igual que la comprobación al entrar); en Prop Hunt se puede entrar con la partida en marcha.
 */
export function toRoomInfo(room: Cached): RoomInfo | null {
  const meta = (room.metadata ?? {}) as Partial<RoomListing>;
  const parsed = roomInfoSchema.safeParse({
    id: room.roomId, name: meta.name || 'Sala', host: meta.host ?? '', mode: meta.mode ?? 'ffa', mapId: meta.mapId ?? 'office-tower', phase: meta.phase ?? 'lobby',
    players: room.clients, max: room.maxClients,
    joinable: !room.locked && room.clients < room.maxClients && !((meta.mode ?? 'ffa') === 'ffa' && (meta.phase ?? 'lobby') !== 'lobby')
  });
  return parsed.success ? parsed.data : null;
}

/** Salas abiertas: primero las que se pueden unir, y entre ellas las más llenas. */
export async function listRooms(): Promise<RoomInfo[]> {
  const rooms = (await matchMaker.query({ name: roomConfig.name }) as Cached[]).filter((room) => !room.private);
  return rooms.map(toRoomInfo).filter((room): room is RoomInfo => room !== null)
    .sort((a, b) => Number(b.joinable) - Number(a.joinable) || b.players - a.players || a.name.localeCompare(b.name)).slice(0, 30);
}
