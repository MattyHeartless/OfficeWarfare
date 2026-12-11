import { useEffect, useState } from 'react';
import type { RoomInfo } from '@office/protocol';
import { maps } from '@office/game-config/maps';
import type { JoinTarget } from '../network/network-manager';

interface Props {
  /** Pide al servidor las salas abiertas. */
  onList(): Promise<RoomInfo[]>;
  onJoin(target: JoinTarget): void;
  /** Sin escena lista o con un intento en curso no se puede entrar. */
  disabled: boolean;
}

const modeLabels = { ffa: 'Todos contra todos', 'prop-hunt': 'Prop Hunt', payroll: 'Corre por tu nómina' } as const;
const phaseLabels = { lobby: 'Esperando', loading: 'Empezando', countdown: 'Empezando', playing: 'Jugando', results: 'Resultados' } as const;
/** Igual que en el servidor: letras, números, espacios, guion y guion bajo; hasta 24. */
const cleanRoomName = (value: string) => value.replace(/[^\p{L}\p{N} _-]/gu, '').slice(0, 24).trim();
const refreshMs = 3000;

/** Salas abiertas para elegir a cuál entrar, o crear una nueva. La lista se actualiza sola. */
export function RoomBrowser({ onList, onJoin, disabled }: Props) {
  const [rooms, setRooms] = useState<RoomInfo[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [name, setName] = useState('');
  useEffect(() => {
    let stopped = false;
    const load = () => onList().then((list) => { if (!stopped) { setRooms(list); setFailed(false); } }).catch(() => { if (!stopped) setFailed(true); });
    void load();
    const timer = setInterval(() => { void load(); }, refreshMs);
    return () => { stopped = true; clearInterval(timer); };
  }, [onList]);

  return <section className="room-browser" aria-label="Salas">
    <form className="room-create" onSubmit={(event) => { event.preventDefault(); onJoin({ create: cleanRoomName(name) || undefined }); }}>
      <input aria-label="Nombre de tu sala" placeholder="Nombre de tu sala (opcional)" autoComplete="off" maxLength={24} value={name} onChange={(event) => setName(event.target.value)} />
      <button type="submit" disabled={disabled}>Crear sala</button>
    </form>
    <h3>Salas abiertas</h3>
    {failed && <p role="alert" className="room-note is-error">No se pudo ver la lista. Se vuelve a intentar sola.</p>}
    {!failed && rooms === null && <p className="room-note">Buscando salas…</p>}
    {rooms?.length === 0 && !failed && <p className="room-note">No hay salas abiertas. Crea la primera.</p>}
    {rooms && rooms.length > 0 && <ul className="room-list">
      {rooms.map((room) => <li key={room.id}>
        <div><strong>{room.name}</strong>
          <small>{modeLabels[room.mode]} · {maps[room.mapId].name.replace('Prop Hunt · ', '')}</small>
          <small>{room.host ? `Creó la sala: ${room.host} · ` : ''}{phaseLabels[room.phase]}</small></div>
        <span className="room-count" aria-label={`${room.players} de ${room.max} personas`}>{room.players}/{room.max}</span>
        <button type="button" disabled={disabled || !room.joinable} onClick={() => onJoin({ roomId: room.id })}>
          {room.joinable ? 'Unirse' : room.players >= room.max ? 'Llena' : 'Cerrada'}</button>
      </li>)}
    </ul>}
  </section>;
}
