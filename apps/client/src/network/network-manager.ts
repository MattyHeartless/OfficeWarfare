import { readCharacterLook } from '../assets/character-catalog';
import { Client, CloseCode } from '@colyseus/sdk';
import type { Room } from '@colyseus/sdk';
import { arenaSnapshotSchema, chatEntrySchema, guestSchema, kickPollSchema, kickResultSchema, neutralInput, pingSchema, roomListSchema } from '@office/protocol';
import type { KickMessage, KickPoll } from '@office/protocol';
import type { ArenaSnapshot, ChatEntry, LobbyMessage, PlayerInput, RoomInfo } from '@office/protocol';
import { createMovementState, cloneColliders, playerCollider, mapSolids, createMapState, liftHeight } from '@office/simulation';
import type { MovementInput, MovementState } from '@office/simulation';
import { chatConfig, networkConfig, roomConfig } from '@office/game-config';
import { maps, isHuntMap, isPayroll, liftSpec } from '@office/game-config/maps';
import type { MapId } from '@office/game-config/maps';
import { MovementPredictor } from './predictor';
import { SnapshotBuffer } from './snapshot-buffer';
import { connectionQuality } from './connection-quality';
import type { ConnectionPhase, NetworkStatus } from './network-status';
const storageKey = 'office-warfare.reconnection';
/** A qué sala entrar: una de la lista, una nueva (con nombre opcional) o, sin indicar, la primera con lugar. */
export type JoinTarget = { roomId: string } | { create: string | undefined; solo?: boolean };
export class NetworkManager {
  /** Clips que el servidor acaba de pagar al terminar una partida. */
  onReward?: (reward: { total: number; balance: number; lines: { label: string; coins: number }[] }) => void;
  readonly predictor: MovementPredictor;
  private readonly storageKey: string;
  private listener: ((status: NetworkStatus) => void) | undefined;
  subscribe(listener: (status: NetworkStatus) => void) { this.listener = listener; listener(this.status()); return () => { if (this.listener === listener) this.listener = undefined; }; }
  readonly buffer = new SnapshotBuffer();
  private room: Room | null = null;
  private snapshot: ArenaSnapshot | null = null;
  private phase: ConnectionPhase = 'local';
  private needsReset = true;
  private previousAlive = true;
  private lastReceived = 0;
  /** Última vuelta del juego, y desde cuándo se cuenta el silencio de la sala (se reinicia si el juego se había trabado). */
  private lastUpdate = 0;
  private listeningSince = 0;
  private latencyMs: number | null = null;
  private recentPings: number[] = [];
  private lastPing = 0;
  private nonce = 0;
  private pings = new Map<number, number>();
  private sent = 0;
  private received = 0;
  private rateStart = performance.now();
  private sentRate = 0;
  private receivedRate = 0;
  private generation = 0;
  private lastRoster = '';
  /** Mensajes del chat de la sala de espera; se vacía al salir de la sala. */
  private chat: ChatEntry[] = [];
  private kickPoll: KickPoll | null = null;
  private kickNote: { text: string; at: number } | null = null;
  private kickedOut = false;
  // Siempre por el mismo puerto de la página: Vite (dev y preview) reenvía /game al servidor. Así funciona por localhost, por la IP de la red y por el túnel.
  private readonly endpoint = import.meta.env.VITE_GAME_SERVER_URL || `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/game`;
  constructor(private readonly onStatus: (status: NetworkStatus) => void, private readonly onError: (message: string) => void, public mapId: MapId = 'corporate-floor-practice') { this.predictor = new MovementPredictor(createMovementState(maps[mapId].spawn), maps[mapId].stepHeight); this.predictor.water = maps[mapId].water ?? []; this.storageKey = `${storageKey}.${mapId === 'office-tower-props' ? 'prop-hunt' : 'ffa'}`; }
  private publish() { const status = this.status(); this.onStatus(status); this.listener?.(status); }
  private saveToken(token: string | null) {
    try { if (token) sessionStorage.setItem(this.storageKey, JSON.stringify({ endpoint: this.endpoint, token })); else sessionStorage.removeItem(this.storageKey); }
    catch (error) { console.warn('No se pudo guardar la reserva de reconexión en esta pestaña.', error); }
  }
  async restore() {
    let saved: unknown;
    try { const text = sessionStorage.getItem(this.storageKey); if (!text) return; saved = JSON.parse(text) as unknown; }
    catch (error) { console.warn('No se pudo recuperar la reserva de esta pestaña.', error instanceof Error ? error.name : typeof error); this.saveToken(null); return; }
    if (typeof saved !== 'object' || !saved || !('endpoint' in saved) || saved.endpoint !== this.endpoint || !('token' in saved) || typeof saved.token !== 'string') { this.saveToken(null); return; }
    const token = saved.token;
    await this.open(() => new Client(this.endpoint).reconnect(token));
  }
  /** Salas abiertas, tal como las ve el servidor en este momento. */
  async listRooms(): Promise<RoomInfo[]> {
    const response = await fetch('/api/rooms', { cache: 'no-store' });
    if (!response.ok) throw new Error('No se pudo ver la lista de salas.');
    return roomListSchema.parse(await response.json());
  }
  async join(name: string, target?: JoinTarget) {
    const roomName = target && 'create' in target ? target.create : undefined;
    const parsed = guestSchema.safeParse({ version: networkConfig.protocolVersion, name, appearance: readCharacterLook(), mapId: this.mapId, mode: isHuntMap(this.mapId) ? 'prop-hunt' : 'ffa', ...(roomName ? { roomName } : {}), ...(target && 'create' in target && target.solo ? { solo: true } : {}) });
    if (!parsed.success) throw new Error(roomName ? 'El nombre de la sala admite 1 a 24 letras, números, espacios o guiones.' : 'Escribe un nombre de 1 a 20 letras, números, espacios o guiones.');
    const client = new Client(this.endpoint);
    try {
      await this.open(() => !target ? client.joinOrCreate(roomConfig.name, parsed.data) : 'roomId' in target ? client.joinById(target.roomId, parsed.data) : client.create(roomConfig.name, parsed.data));
    } catch (error) {
      if (target && 'roomId' in target) throw new Error('No se pudo entrar a esa sala. Puede que ya esté llena o se haya cerrado: actualiza la lista y elige otra.');
      throw error;
    }
  }
  private async open(connect: () => Promise<Room>) {
    if (this.room || this.phase === 'connecting') throw new Error('Ya hay una conexión en curso.');
    const generation = ++this.generation;
    // Cada sala empieza en blanco: nada del chat ni de las votaciones de la anterior.
    this.chat = []; this.kickPoll = null; this.kickNote = null; this.kickedOut = false; this.snapshot = null; this.lastRoster = '';
    this.phase = 'connecting'; this.needsReset = true; this.publish();
    let joined: Room | null = null;
    let expired = false;
    let connectTimeout: ReturnType<typeof setTimeout> | undefined;
    let snapshotTimeout: ReturnType<typeof setTimeout> | undefined;
    try {
      const pending = connect();
      void pending.then(async (room) => {
        if (expired || generation !== this.generation) await room.leave();
      }).catch((error: unknown) => { if (expired) console.warn('Se cerró un intento de conexión tardío.', error instanceof Error ? error.name : typeof error); });
      joined = await Promise.race([pending, new Promise<never>((_, reject) => { connectTimeout = setTimeout(() => { expired = true; reject(new Error('La conexión tardó demasiado.')); }, roomConfig.joinTimeoutMs); })]);
      clearTimeout(connectTimeout);
      const room = joined;
      if (generation !== this.generation) { await room.leave(); return; }
      this.room = room;
      room.reconnection.minUptime = 0; room.reconnection.minDelay = roomConfig.reconnectMinDelayMs;
      room.reconnection.delay = roomConfig.reconnectMinDelayMs; room.reconnection.maxDelay = roomConfig.reconnectMaxDelayMs;
      room.reconnection.maxRetries = roomConfig.reconnectRetries; room.reconnection.maxEnqueuedMessages = 0;
      await new Promise<void>((resolve, reject) => {
        snapshotTimeout = setTimeout(() => reject(new Error('La sala no respondió a tiempo. Vuelve a conectar.')), roomConfig.joinTimeoutMs);
        room.onMessage<unknown>('snapshot', (payload) => {
          // Ya saliste de esta sala: un aviso que venía en camino no debe regresarte a ella.
          if (this.room !== room) { clearTimeout(snapshotTimeout); resolve(); return; }
          const parsed = arenaSnapshotSchema.safeParse(payload);
          if (!parsed.success) { console.error('Snapshot incompatible.', parsed.error); this.onError('La sala envió un estado incompatible.'); return; }
          const data = parsed.data;
          if (!this.needsReset && data.tick <= (this.snapshot?.tick ?? -1)) return;
          const own = data.players.find((player) => player.id === room.sessionId);
          if (!own) return;
          const mapChanged = data.mapId !== this.mapId;
          if (mapChanged) { this.mapId = data.mapId; this.buffer.clear(); }
          // Siempre: en solo se puede cambiar de mapa antes de conectarse.
          this.predictor.tiring = isPayroll(data.mapId); this.predictor.stepHeight = maps[data.mapId].stepHeight; this.predictor.water = maps[data.mapId].water ?? []; this.predictor.liftInterior = liftSpec(data.mapId)?.interior;
          const previousLobby = this.snapshot?.lobby?.phase;
          const now = performance.now(); this.received += new TextEncoder().encode(JSON.stringify(payload)).byteLength;
          this.lastReceived = now; this.snapshot = data; this.buffer.push(data, now);
          this.predictor.rule = { player: own, phase: data.hunt?.phase }; this.predictor.stun = own.stun;
          const solids = this.solids();
          // Al empezar o terminar una partida el servidor recoloca a todos.
          if (!this.needsReset && (mapChanged || previousLobby !== data.lobby?.phase)) this.predictor.reset(own.state, own.lastProcessedSequence);
          if (this.needsReset) {
            this.predictor.reset(own.state, own.lastProcessedSequence); this.needsReset = false;
            this.phase = 'connected'; this.saveToken(room.reconnectionToken); this.publish();
          } else if (!own.combat.alive || (this.previousAlive === false && own.combat.alive)) { this.predictor.reset(own.state, own.lastProcessedSequence); } else if (data.mapState.heli?.pilot === own.id) this.predictor.follow(own.state); else this.predictor.reconcile(own.state, own.lastProcessedSequence, solids, data.mapState.lift.riders.includes(own.id) ? data.mapState.lift.y : undefined);
          this.previousAlive = own.combat.alive;
          const roster = JSON.stringify([data.mapId, data.players.map((player) => [player.id, player.name, player.connected, player.combat.eliminations, player.combat.deaths, player.combat.alive]), data.lobby, data.payroll?.phase, data.payroll?.cycle, data.payroll?.crossed.length]);
          if (roster !== this.lastRoster) { this.lastRoster = roster; this.publish(); }
          clearTimeout(snapshotTimeout); resolve();
        });
        room.onMessage<unknown>('pong', (payload) => {
          const pong = pingSchema.safeParse(payload);
          if (!pong.success) return;
          const start = this.pings.get(pong.data.nonce);
          if (start !== undefined) { this.latencyMs = performance.now() - start; this.recentPings = [...this.recentPings.slice(-4), this.latencyMs]; this.pings.delete(pong.data.nonce); }
        });
        room.onMessage<unknown>('kick-poll', (payload) => {
          const message = kickPollSchema.safeParse(payload);
          if (!message.success) return;
          this.kickPoll = message.data.poll; this.publish();
        });
        room.onMessage<unknown>('kick-result', (payload) => {
          const message = kickResultSchema.safeParse(payload);
          if (!message.success) return;
          const { outcome, targetName, text } = message.data;
          const line = outcome === 'kicked' ? `${targetName} fue expulsado de la sala.` : outcome === 'rejected' ? `No alcanzaron los votos: ${targetName} se queda.`
            : outcome === 'expired' ? `Se acabó el tiempo: ${targetName} se queda.` : outcome === 'cancelled' ? `${targetName} ya se fue; no hace falta votar.` : text ?? 'No se pudo proponer la votación.';
          this.kickNote = { text: line, at: Date.now() }; this.publish();
        });
        room.onMessage('kicked', () => { this.kickedOut = true; this.publish(); });
        room.onMessage<unknown>('chat', (payload) => {
          const entry = chatEntrySchema.safeParse(payload);
          // Un mensaje rezagado de una sala que ya dejaste no se mezcla con la actual.
          if (!entry.success || this.room !== room) return;
          this.chat = [...this.chat, entry.data].slice(-chatConfig.history); this.publish();
        });
        room.onMessage<{ total: number; balance: number; lines: { label: string; coins: number }[] }>('reward', (reward) => this.onReward?.(reward));
        room.onMessage('notice', () => this.onError('La sala rechazó una entrada. Si ocurre de nuevo, vuelve a conectar.'));
        room.onDrop(() => { if (this.room !== room) return; this.phase = 'reconnecting'; this.needsReset = true; this.latencyMs = null; this.recentPings = []; this.pings.clear(); this.lastPing = 0; this.buffer.clear(); this.publish(); });
        room.onReconnect(() => { if (this.room !== room) return; this.needsReset = true; this.buffer.clear(); });
        room.onError((code) => {
          if (this.phase === 'reconnecting') console.warn('Se reintentará la conexión con la sala.');
          else console.error('Conexión de sala rechazada. Código:', typeof code === 'number' ? code : 'transporte');
          reject(new Error('No se pudo completar la conexión con la sala.'));
        });
        room.onLeave(() => {
          if (this.room !== room) return;
          this.room = null; this.phase = 'disconnected'; this.needsReset = true; this.chat = [];
          this.saveToken(null); this.buffer.clear(); this.publish(); clearTimeout(snapshotTimeout);
          reject(new Error('Se cerró la conexión. Puedes volver a conectar.'));
        });
      });
    } catch (error) {
      if (joined && this.room === joined) { this.room = null; await joined.leave(); }
      if (generation === this.generation) { this.phase = 'disconnected'; this.saveToken(null); this.publish(); }
      // Un error del SDK puede contener una URL con token: conservar categoría, nunca el token.
      console.error('No se pudo conectar a una sala.', error instanceof Error ? error.name : typeof error);
      // Si te expulsaron hace poco, el servidor lo dice con palabras claras (sin datos sensibles): se muestra tal cual.
      if (error instanceof Error && /expulsaron/.test(error.message)) throw new Error(error.message);
      throw new Error('No se pudo conectar. Comprueba que el servidor esté disponible y vuelve a intentar.');
    } finally { clearTimeout(connectTimeout); clearTimeout(snapshotTimeout); }
  }
  get connected() { return this.phase === 'connected' && !this.needsReset && !!this.room?.connection.isOpen; }
  get active() { return this.phase !== 'local'; }
  get players() { return this.snapshot?.players ?? []; }
  get localPlayer() { return this.snapshot?.players.find((player) => player.id === this.room?.sessionId); }
  get hunt() { return this.snapshot?.hunt; }
  get payroll() { return this.snapshot?.payroll; }
  /** Dónde está una persona según el último dato del servidor (para apuntarle desde los cañones). */
  positionOf(id: string) { return this.snapshot?.players.find(p => p.id === id)?.state.position; }
  get serverTick() { return this.snapshot?.tick ?? 0; }
  get grenades() { return this.snapshot?.grenades ?? []; }
  get rockets() { return this.snapshot?.rockets ?? []; }
  get vests() { return this.snapshot?.vests ?? []; }
  get mugs() { return this.snapshot?.mugs ?? []; }
  get medkits() { return this.snapshot?.medkits ?? []; }
  get snipers() { return this.snapshot?.snipers ?? []; }
  get bazookas() { return this.snapshot?.bazookas ?? []; }
  get jugs() { return this.snapshot?.jugs ?? []; }
  get lobby() { return this.snapshot?.lobby; }
  sendLobby(message: LobbyMessage) { this.room?.send('lobby', message); }
  sendKick(message: KickMessage) { this.room?.send('kick', message); }
  sendChat(text: string) { this.room?.send('chat', { type: 'chat', text }); }
  step(intent: MovementInput & { fire?: boolean; reload?: boolean; grenade?: boolean; interact?: boolean; liftFloor?: number | null; transform?: boolean; revert?: boolean; freeze?: boolean; clone?: boolean; turn?: number }): MovementState {
    if (!this.connected || (this.lobby && this.lobby.phase !== 'playing') || this.predictor.pendingCount >= networkConfig.maxPendingInputs) return this.predictor.state;
    // Muerto no se manda nada: el servidor lo ignora, y lo que viaja en el aire al reaparecer se aplicaría con la dirección de cuando moriste.
    if (this.localPlayer?.combat.alive === false) { this.predictor.nextSequence++; return this.predictor.state; }
    const frame: PlayerInput = { ...neutralInput(this.predictor.nextSequence), ...intent, pitch: this.orientationPitch };
    this.sent += new TextEncoder().encode(JSON.stringify(frame)).byteLength;
    this.room?.send('input', frame);
    // Pilotando no se predice: la posición la manda el helicóptero.
    if (this.snapshot?.mapState.heli?.pilot === this.room?.sessionId) { this.predictor.nextSequence++; return this.predictor.state; }
    // Dentro de la cabina en movimiento te mueves libremente, pero la altura la manda la cabina.
    const lift = this.snapshot?.mapState.lift, riding = lift?.riders.includes(this.room?.sessionId ?? '');
    return this.predictor.predict(frame, riding ? [] : this.solids(), riding && lift ? liftHeight(lift, this.presentationTick(performance.now()), liftSpec(this.mapId)?.floorHeight) + (liftSpec(this.mapId)?.baseY ?? 0) : undefined);
  }
  get mapState() { return this.snapshot?.mapState ?? createMapState(this.mapId); }
  presentationTick(now: number) { return (this.snapshot?.tick ?? 0) + Math.max(0, Math.min(2, (now-this.lastReceived)*networkConfig.simulationHz/1000)); }
  orientationPitch = 0;
  solids() { return [...mapSolids(this.mapId, this.mapState, this.snapshot?.tick ?? 0, this.snapshot?.hunt?.seed), ...(this.snapshot?.players ?? []).filter((p) => p.id !== this.room?.sessionId && p.combat.alive).map(playerCollider),
    ...cloneColliders(this.snapshot?.hunt?.clones ?? [], playerCollider({ id: this.room?.sessionId ?? '', state: this.predictor.state, disguise: this.localPlayer?.disguise ?? null }))]; }
  update(now: number) {
    // Si el juego estuvo trabado (cargando, equipo lento), lo que mandó la sala aún espera su turno: eso no es un corte.
    if (now - this.lastUpdate > roomConfig.stallMs) this.listeningSince = now;
    this.lastUpdate = now;
    if (this.connected && now - Math.max(this.lastReceived, this.listeningSince) > roomConfig.snapshotTimeoutMs) {
      // Con un código de «reintentar»: al cerrar con 1000 la librería lo toma como salida voluntaria y ya no vuelve.
      this.phase = 'reconnecting'; this.needsReset = true; this.publish(); this.room?.connection.close(CloseCode.MAY_TRY_RECONNECT, 'Sin actualizaciones.');
    }
    if (this.connected && now - this.lastPing >= roomConfig.pingIntervalMs) {
      this.lastPing = now; const nonce = ++this.nonce; this.pings.set(nonce, now);
      for (const [key, value] of this.pings) if (now - value > roomConfig.joinTimeoutMs) this.pings.delete(key);
      this.room?.send('ping', { nonce });
    }
    if (now - this.rateStart >= 1000) {
      const elapsed = (now - this.rateStart) / 1000; this.sentRate = this.sent / elapsed; this.receivedRate = this.received / elapsed;
      this.sent = 0; this.received = 0; this.rateStart = now;
    }
  }
  status(): NetworkStatus {
    return { phase: this.phase, mapId: this.mapId, roomId: this.room?.roomId ?? '', sessionId: this.room?.sessionId ?? '',
      players: (this.snapshot?.players ?? []).map(({ id, name, connected, bot, appearance, points, combat, owned, loadout }) => ({ id, name, connected, bot, appearance, points, owned, loadout, alive: combat.alive, eliminations: combat.eliminations, deaths: combat.deaths })), lobby: this.snapshot?.lobby, payroll: this.snapshot?.payroll, chat: this.chat, kickPoll: this.kickPoll, kickNote: this.kickNote, kickedOut: this.kickedOut,
      latencyMs: this.latencyMs, connection: this.connected ? connectionQuality(this.recentPings, this.buffer.delayMs, performance.now() - this.lastReceived) : null, receivedBytesPerSecond: this.receivedRate, sentBytesPerSecond: this.sentRate,
      corrections: this.predictor.corrections, serverTick: this.snapshot?.tick ?? 0,
      serverTickRate: this.snapshot?.metrics.tickRate ?? 0, serverSimulationMs: this.snapshot?.metrics.simulationMs ?? 0 };
  }
  debug() { return structuredClone({ ...this.status(), pendingInputs: this.predictor.pendingCount, authoritative: this.snapshot, correctionDistance: this.predictor.correctionDistance }); }
  async leave() {
    ++this.generation; const room = this.room; this.room = null;
    this.phase = 'local'; this.snapshot = null; this.buffer.clear(); this.needsReset = true; this.lastRoster = ''; this.chat = []; this.kickPoll = null; this.kickNote = null; this.kickedOut = false;
    this.saveToken(null); this.pings.clear(); this.latencyMs = null; this.recentPings = []; this.publish();
    if (room) await room.leave();
  }
  dispose() {
    ++this.generation; const room = this.room; this.room = null;
    // Conservar el token al recargar; la salida voluntaria sí lo elimina.
    if (room) { room.reconnection.enabled = false; room.connection.close(1000, 'Se cerró la vista.'); }
    this.buffer.clear(); this.pings.clear();
  }
}
