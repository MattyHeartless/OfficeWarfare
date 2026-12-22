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
  // El nombre solo se pide cuando se quiere crear una sala.
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState('');
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let stopped = false;
    const load = () => onList().then((list) => { if (!stopped) { setRooms(list); setFailed(false); } }).catch(() => { if (!stopped) setFailed(true); });
    void load();
    const timer = setInterval(() => { void load(); }, refreshMs);
    return () => { stopped = true; clearInterval(timer); };
  }, [onList, reload]);
  const search = query.trim().toLocaleLowerCase('es');
  const shown = rooms?.filter((room) => !search || room.name.toLocaleLowerCase('es').includes(search) || room.host?.toLocaleLowerCase('es').includes(search));

  return <section className="room-browser" aria-label="Salas">
    <div className="room-create">
      <button type="button" className="room-new" disabled={disabled} aria-expanded={creating} onClick={() => setCreating((open) => !open)}><StaplerIcon />Crear sala <span aria-hidden="true">+</span></button>
      {creating && <form onSubmit={(event) => { event.preventDefault(); const create = cleanRoomName(name); if (create) onJoin({ create }); }}
        onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); setCreating(false); } }}>
        <input autoFocus aria-label="Nombre de tu sala" placeholder="Nombre de la sala" required autoComplete="off" maxLength={24} value={name} onChange={(event) => setName(event.target.value)} />
        <button type="submit" disabled={disabled || !cleanRoomName(name)}>Aceptar</button>
      </form>}
    </div>
    <div className="room-sheet">
      <h3>Salas disponibles</h3>
      <div className="room-scroll">
        {failed && <p role="alert" className="room-note is-error">No se pudo ver la lista. Se vuelve a intentar sola.</p>}
        {!failed && rooms === null && <p className="room-note">Buscando salas…</p>}
        {rooms?.length === 0 && !failed && <p className="room-note">No hay salas abiertas. Crea la primera.</p>}
        {shown && rooms!.length > 0 && shown.length === 0 && <p className="room-note">Ninguna sala coincide con la búsqueda.</p>}
        {shown && shown.length > 0 && <ul className="room-list">
          {shown.map((room) => <li key={room.id} title={room.host ? `Creó la sala: ${room.host}` : undefined}>
            <div><strong>Sala: {room.name}</strong>
              <small>Modo: {modeLabels[room.mode]} · {maps[room.mapId].name.replace('Prop Hunt · ', '')}</small>
              <small>Jugadores: {room.players}/{room.max} · {phaseLabels[room.phase]}</small></div>
            <button type="button" disabled={disabled || !room.joinable} onClick={() => onJoin({ roomId: room.id })}>
              {room.joinable ? <>Unirse <span aria-hidden="true">↗</span></> : room.players >= room.max ? 'Llena' : 'Cerrada'}</button>
          </li>)}
        </ul>}
      </div>
      <div className="room-tools">
        <label><span aria-hidden="true">🔍</span><input type="search" aria-label="Buscar sala" placeholder="Buscar sala o anfitrión…" autoComplete="off" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        <button type="button" onClick={() => setReload((n) => n + 1)}>Recargar <span aria-hidden="true">↻</span></button>
      </div>
    </div>
  </section>;
}

/** Engrapadora del botón de crear sala. */
function StaplerIcon() {
  return <svg viewBox="0 0 32 24" aria-hidden="true"><path d="M3 13 25 3c2-1 5 1 4 4l-1 3-22 6z" /><path d="M2 18h28v4H2z" /><path d="m8 16 14-3v4H8z" /></svg>;
}
