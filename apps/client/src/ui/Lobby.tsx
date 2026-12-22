import type { MapId } from '@office/game-config/maps';
import { useEffect, useRef, useState } from 'react';
import { roomSizeChoices } from '@office/game-config';
import { huntConfig, huntSettingChoices } from '@office/game-config/prop-hunt';
import type { HuntSettings } from '@office/game-config/prop-hunt';
import { defaultCharacterLook } from '@office/game-config/characters';
import type { createLobbyPreview } from '../game/lobby-preview';
import type { NetworkStatus } from '../network/network-status';
import { ffaChoices, ffaMaps, huntMaps, ffaConfig } from '@office/game-config/ffa';
import { payrollChoices, payrollConfig, botConfig } from '@office/game-config/payroll';
import type { FfaSettings } from '@office/game-config/ffa';
import { maps } from '@office/game-config/maps';
import type { WeaponId } from '@office/game-config';
import { LoadoutPicker } from './LoadoutPicker';
import { LobbyChat } from './LobbyChat';

interface Props {
  network: NetworkStatus; title: string; propHunt: boolean;
  onReady(ready: boolean): void; onStart(): void; onLeave(): void; onSettings(settings: HuntSettings): void;
  onFfaSettings(settings: Partial<FfaSettings>): void; onHuntMap(mapId: typeof huntMaps[number]): void; onMode(mode: 'ffa' | 'prop-hunt' | 'payroll'): void;
  /** Jugando solo: misma sala, con modo y mapa, sin compañeros ni ajustes de partida. */
  solo?: { canEnter: boolean; onMap(mapId: MapId): void } | undefined; onLoadout(weapons: WeaponId[]): void;
  /** Sin esto no hay chat (por ejemplo, jugando solo). */
  onChat?: ((text: string) => void) | undefined;
  /** Solo quien creó la sala: propone expulsar a alguien (los demás votan). */
  onKick?: ((id: string) => void) | undefined;
  /** El engrane (Escape hace lo mismo) abre el menú de la sala; `blocked` apaga la sala mientras está abierto. */
  onMenu(): void; blocked: boolean;
  onMaxPlayers?: ((value: number) => void) | undefined;
}
const fields: { key: keyof HuntSettings; label: string; text(value: number): string }[] = [
  { key: 'huntSeconds', label: 'Tiempo de cacería', text: (s) => `${s / 60} min` },
  { key: 'hideSeconds', label: 'Tiempo para esconderse', text: (s) => `${s} s` },
  { key: 'rounds', label: 'Rondas', text: (n) => String(n) }
];

export function Lobby({ network, title, propHunt, onReady, onStart, onLeave, onSettings, onFfaSettings, onHuntMap, onMode, solo, onLoadout, onChat, onKick, onMenu, blocked, onMaxPlayers }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const preview = useRef<Awaited<ReturnType<typeof createLobbyPreview>> | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  /** Guarda la tabla de ajustes para ver la sala completa. */
  const [folded, setFolded] = useState(false);

  useEffect(() => {
    const surface = host.current;
    if (!surface) return;
    let disposed = false;
    void import('../game/lobby-preview').then(async ({ createLobbyPreview }) => {
      const view = await createLobbyPreview(surface, undefined, false, true);
      if (disposed) { view.dispose(); return; }
      preview.current = view; setLoaded(true);
    }).catch((error: unknown) => { console.error('No se pudo mostrar a los personajes.', error); if (!disposed) setFailed(true); });
    return () => { disposed = true; preview.current?.dispose(); preview.current = null; };
  }, []);

  // Los bots no se listan ni se muestran en la sala: solo se cuentan.
  const members = network.players.filter((p) => !p.bot);
  const botCount = network.players.length - members.length;
  const looks = JSON.stringify(members.map((p) => [p.id, p.appearance]));
  useEffect(() => {
    if (loaded) preview.current?.show(members.map((p) => ({ id: p.id, look: p.appearance ?? defaultCharacterLook })), network.sessionId, solo ? 0 : network.lobby?.maxPlayers ?? 0);
  }, [loaded, looks, network.lobby?.maxPlayers]); // eslint-disable-line react-hooks/exhaustive-deps

  const lobby = network.lobby!;
  const isHost = lobby.host === network.sessionId;
  const ready = lobby.ready.includes(network.sessionId);
  const connected = members.filter((p) => p.connected);
  const missing = connected.filter((p) => p.id !== lobby.host && !lobby.ready.includes(p.id)).length;
  const payroll = lobby.ffa?.settings.mapId === 'nomina';
  const tooFew = !solo && !lobby.solo && connected.length + botCount < (propHunt ? huntConfig.minPlayers : payroll ? payrollConfig.minPlayers : ffaConfig.minPlayers);
  const status = tooFew ? 'Falta al menos otra persona'
    : missing ? (missing === 1 ? 'Falta 1 persona por estar lista' : `Faltan ${missing} personas por estar listas`)
      : isHost ? 'Todos listos: puedes iniciar' : 'Todos listos: esperando a quien creó la sala';

  const me = members.find((p) => p.id === network.sessionId);

  const modeField = <label>Modo<select aria-label="Modo" value={propHunt ? 'prop-hunt' : payroll ? 'payroll' : 'ffa'} onChange={e => onMode(e.target.value as 'ffa' | 'prop-hunt' | 'payroll')}>
    <option value="ffa">Todos contra todos</option><option value="prop-hunt">Prop Hunt</option><option value="payroll">Corre por tu nómina</option></select></label>;

  const sizeField = <label>Máximo de jugadores<select aria-label="Máximo de jugadores" value={lobby.maxPlayers} onChange={e => onMaxPlayers?.(Number(e.target.value))}>
    {roomSizeChoices.map(n => <option key={n} value={n} disabled={n < members.length}>{n}</option>)}</select></label>;

  return <section className="lobby lobby-board" aria-label="Sala de espera" inert={blocked}>
    <header><div><p className="eyebrow"><span aria-hidden="true">📌 </span>{solo ? 'JUGANDO SOLO' : 'SALA DE ESPERA'}</p><h2>{payroll ? 'Corre por tu nómina' : title}</h2></div>
      <p>{solo ? 'Sin rivales: para conocer el mapa' : <>Sala <strong>{network.roomId}</strong> · {members.length}/{lobby.maxPlayers} personas{botCount > 0 && <> · {botCount} bots</>}</>}</p></header>
    <button type="button" className="lobby-gear" aria-label="Configuraciones" title="Configuraciones (Esc)" onClick={onMenu}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3.2" /><path d="M9.8 5L10.2 2.4L13.8 2.4L14.2 5L15.3 5.5L17.6 3.9L20.1 6.4L18.5 8.7L19 9.8L21.6 10.2L21.6 13.8L19 14.2L18.5 15.3L20.1 17.6L17.6 20.1L15.3 18.5L14.2 19L13.8 21.6L10.2 21.6L9.8 19L8.7 18.5L6.4 20.1L3.9 17.6L5.5 15.3L5 14.2L2.4 13.8L2.4 10.2L5 9.8L5.5 8.7L3.9 6.4L6.4 3.9L8.7 5.5Z" /></svg></button>
    <div className={`lobby-config${folded ? ' is-folded' : ''}`}>
      <button type="button" className="lobby-fold" aria-expanded={!folded} aria-label={folded ? 'Mostrar los ajustes' : 'Ocultar los ajustes'} title={folded ? 'Mostrar los ajustes' : 'Ocultar los ajustes'} onClick={() => setFolded((value) => !value)}>{folded ? '▶' : '◀'}</button>
    {solo && <fieldset className="lobby-settings">
      <legend>Elige qué recorrer</legend>
      {modeField}
      <label>Mapa<select aria-label="Mapa" value={network.mapId} onChange={e => solo.onMap(e.target.value as MapId)}>
        {(propHunt ? huntMaps : ffaMaps).map(id => <option key={id} value={id}>{maps[id].name.replace('Prop Hunt · ', '')}</option>)}</select></label>
      <p>{propHunt ? 'Recorre el mapa con los objetos repartidos y prueba disfraces.' : 'Recorre el mapa y prueba tus armas.'}</p>
    </fieldset>}
    {!solo && propHunt && <fieldset className="lobby-settings" disabled={!isHost}>
      <legend>{isHost ? 'Configura la partida' : 'La configura quien creó la sala'}</legend>
      {modeField}
      {sizeField}
      <label>Mapa<select aria-label="Mapa" value={network.mapId} onChange={e => onHuntMap(e.target.value as typeof huntMaps[number])}>
        {huntMaps.map(id => <option key={id} value={id}>{maps[id].name.replace('Prop Hunt · ', '')}</option>)}</select></label>
      {fields.map(({ key, label, text }) => <label key={key}>{label}
        <select value={lobby.settings[key]} onChange={(event) => onSettings({ ...lobby.settings, [key]: Number(event.target.value) })}>
          {huntSettingChoices[key].map((value) => <option key={value} value={value}>{text(value)}</option>)}
        </select></label>)}
    </fieldset>}
    {!solo && payroll && lobby.ffa && <fieldset className="lobby-settings" disabled={!isHost}>
      <legend>{isHost ? 'Configura la partida' : 'La configura quien creó la sala'}</legend>
      {!lobby.solo && modeField}
      {!lobby.solo && sizeField}
      <label>Tiempo para llegar<select aria-label="Tiempo para llegar" value={lobby.ffa.settings.durationSeconds} onChange={e => onFfaSettings({ durationSeconds: Number(e.target.value) })}>
        {payrollChoices.timeSeconds.map(s => <option key={s} value={s}>{s} s</option>)}</select></label>
      <label>Bots<select aria-label="Bots" value={lobby.ffa.settings.bots} onChange={e => onFfaSettings({ bots: Number(e.target.value) })}>
        {[...new Set([...botConfig.choices, lobby.ffa.settings.bots])].sort((a, b) => a - b).map(n => <option key={n} value={n}>{n === 0 ? 'Sin bots' : n === 1 ? '1 bot' : `${n} bots`}</option>)}</select></label>
      <p>Bots: compañeros que corren solos (hasta {botConfig.max}). <strong>No pagan clips: son máquinas, no cobran quincena.</strong></p>
      <p>Corre cuando canta, congélate cuando mira. Gana el último en pie.</p>
    </fieldset>}
    {!solo && !payroll && lobby.ffa && <fieldset className="lobby-settings" disabled={!isHost}>
      <legend>{isHost ? 'Configura la partida' : 'La configura quien creó la sala'}</legend>
      {modeField}
      {sizeField}
      <label>Mapa<select aria-label="Mapa" value={lobby.ffa.settings.mapId} onChange={e => onFfaSettings({ mapId: e.target.value as FfaSettings['mapId'] })}>
        {ffaMaps.map(id => <option key={id} value={id}>{maps[id].name}</option>)}</select></label>
      <label>Duración<select aria-label="Duración" value={lobby.ffa.settings.durationSeconds} onChange={e => onFfaSettings({ durationSeconds: Number(e.target.value) })}>
        {ffaChoices.durationSeconds.map(s => <option key={s} value={s}>{s / 60} min</option>)}</select></label>
      <label>Límite de eliminaciones<select aria-label="Límite de eliminaciones" value={lobby.ffa.settings.eliminationLimit} onChange={e => onFfaSettings({ eliminationLimit: Number(e.target.value) })}>
        {ffaChoices.eliminationLimit.map(n => <option key={n} value={n}>{n}</option>)}</select></label>
      <label className="lobby-check"><input type="checkbox" aria-label="Sin balazos, solo teclazos" checked={lobby.ffa.settings.meleeOnly} onChange={e => onFfaSettings({ meleeOnly: e.target.checked })} />Sin balazos: solo teclazos y tazazos</label>

    </fieldset>}
    {!solo && lobby.ffa?.settings.meleeOnly && <p className="lobby-melee-note" role="status">Junta sin balazos: todos arreglan sus diferencias a golpes de oficina, con las mismas armas, hayas comprado o no.</p>}
    </div>
    {!solo && !payroll && !lobby.ffa?.settings.meleeOnly && <LoadoutPicker owned={me?.owned} loadout={me?.loadout} onChange={onLoadout} />}
    <div className="lobby-main">
      <div className="lobby-stage">
        <div ref={host} className="lobby-view" />
        {failed && <p role="alert">No se pudieron mostrar los personajes.</p>}
        <ul className="lobby-members" style={{ ['--lobby-column' as string]: `${100 / Math.max(4, members.length)}%` }}>
          {members.map((player) => {
            const state = solo ? 'Listo para recorrer' : !player.connected ? 'Reconectando…' : player.id === lobby.host ? 'Creó la sala' : lobby.ready.includes(player.id) ? '✓ Listo' : 'No está listo';
            return <li key={player.id} className={lobby.ready.includes(player.id) || player.id === lobby.host ? 'is-ready' : ''}>
              <span className="lobby-mug" aria-hidden="true">☕</span><strong>{player.name}{player.id === network.sessionId && ' (tú)'}</strong><small>{state}{player.id === lobby.host && !solo && <span aria-hidden="true"> ★</span>}</small>
              {!solo && onKick && lobby.host === network.sessionId && player.id !== network.sessionId && <button type="button" className="lobby-kick" title={`Proponer expulsar a ${player.name}`} aria-label={`Expulsar a ${player.name}`} disabled={!!network.kickPoll} onClick={() => onKick(player.id)}>✕</button>}</li>;
          })}
        </ul>
      </div>
      {!solo && onChat && <LobbyChat entries={network.chat} me={network.sessionId} onSend={onChat} />}
    </div>
    <footer>
      <button type="button" className="text-button" onClick={onLeave}><span aria-hidden="true">← </span>{solo ? 'Volver al menú' : 'Salir de la sala'}</button>
      <p role="status" data-testid="lobby-status" id="lobby-status" className={!solo && (tooFew || missing > 0) ? 'is-warning' : ''}>{solo ? (solo.canEnter ? 'Todo listo' : 'Preparando el mapa…') : status}</p>
      {solo
        ? <button type="button" className="primary" disabled={!solo.canEnter} onClick={onStart}>Entrar <span>▶</span></button>
        : isHost
        ? <button type="button" className="primary" aria-describedby="lobby-status" disabled={tooFew || missing > 0} onClick={onStart}>Iniciar partida <span>▶</span></button>
        : <button type="button" className="primary" aria-pressed={ready} onClick={() => onReady(!ready)}>{ready ? 'Ya no estoy listo' : 'Estoy listo'} <span>{ready ? '✕' : '✓'}</span></button>}
    </footer>
  </section>;
}
