import { randomInt } from 'node:crypto';
import { isHuntMap } from '@office/game-config/maps';
import { Room, ServerError } from '@colyseus/core';
import type { Client, AuthContext } from '@colyseus/core';
import { ArenaSimulation } from '@office/simulation';
import { guestSchema } from '@office/protocol';
import { pingSchema, lobbyMessageSchema } from '@office/protocol';
import type { ArenaSnapshot, Guest, PlayerInput } from '@office/protocol';
import { networkConfig, roomConfig } from '@office/game-config';
import { InputGate } from './input-gate.js';
import { freeWeapons, rewardFor, weaponSlots } from '@office/game-config';
import { defaultCharacterLook } from '@office/game-config/characters';
import { restrictLook } from '@office/game-config/shop';
import type { MatchSummary } from '@office/game-config';
import type { AccountStore } from './accounts/store.js';
import { sessionToken } from './accounts/api.js';

export class ArenaRoom extends Room {
  simulation = new ArenaSimulation();
  readonly gates = new Map<string, InputGate>();
  reconnectionSeconds: number = roomConfig.reconnectSeconds;
  useLobby = true;
  /** Sin base de cuentas (pruebas) no hay monedas. */
  accounts: AccountStore | undefined = undefined;
  /** Qué cuenta está detrás de cada jugador de la sala; los invitados no aparecen. */
  private signedIn = new Map<string, number>();
  private simulationMs = 0;
  private tickRate: number = networkConfig.simulationHz;
  private rateStart = performance.now();
  private rateTicks = 0;
  onCreate(options: unknown) {
    this.simulation = new ArenaSimulation(guestSchema.parse(options).mapId, randomInt(2 ** 31), this.useLobby);
    this.maxClients = networkConfig.maxPlayers;
    this.maxMessagesPerSecond = networkConfig.maxMessagesPerSecond;
    this.onMessage('input', (client, payload: unknown) => {
      const gate = this.gates.get(client.sessionId);
      if (!gate) return;
      const result = gate.receive(payload, performance.now());
      if (result === 'invalid') client.send('notice', { type: 'notice', code: 'invalid-input' });
      if (result === 'rate-limited' || gate.invalid >= roomConfig.maxInvalidMessages) client.leave(4000, 'Se rechazaron demasiadas entradas.');
    });
    this.onMessage('lobby', (client, payload: unknown) => {
      const parsed = lobbyMessageSchema.safeParse(payload);
      if (!parsed.success) { client.send('notice', { type: 'notice', code: 'invalid-input' }); return; }
      const message = parsed.data;
      if (message.type === 'ffa-settings') this.simulation.setFfaSettings(client.sessionId, message.settings);
      else if (message.type === 'loaded') this.simulation.loaded(client.sessionId, message.mapId, message.revision);
      else if (message.type === 'ready') this.simulation.setReady(client.sessionId, message.ready);
      else if (message.type === 'settings') this.simulation.setSettings(client.sessionId, message.settings);
      else if (message.type === 'mode') this.simulation.setMode(client.sessionId, message.mode);
      else if (message.type === 'hunt-map') this.simulation.setHuntMap(client.sessionId, message.mapId);
      else if (message.type === 'loadout') this.simulation.setLoadout(client.sessionId, message.weapons);
      else if (message.type === 'again') { this.simulation.again(client.sessionId); if (this.simulation.lobby?.phase === 'lobby') void this.unlock(); }
      else if (this.simulation.start(client.sessionId) && this.simulation.lobby?.ffa) void this.lock();
    });
    this.onMessage('ping', (client, payload: unknown) => { const parsed = pingSchema.safeParse(payload); if (parsed.success) client.send('pong', parsed.data); });
    this.onMessage('*', (client) => { client.send('notice', { type: 'notice', code: 'invalid-input' }); });
    this.setFixedTimestep(() => {
      const start = performance.now();
      const inputs = new Map<string, PlayerInput>();
      for (const [id, gate] of this.gates) { const next = gate.next(); if (next) inputs.set(id, next); }
      this.simulation.step(inputs);
      if (this.simulation.matchSummary) { const summary = this.simulation.matchSummary; this.simulation.matchSummary = null; this.reward(summary); }
      this.simulationMs = performance.now() - start; this.rateTicks++;
      if (start - this.rateStart >= 1000) { this.tickRate = this.rateTicks * 1000 / (start - this.rateStart); this.rateTicks = 0; this.rateStart = start; }
      if (this.simulation.tick % (networkConfig.simulationHz / networkConfig.snapshotHz) === 0) this.broadcast('snapshot', this.snapshot());
    }, networkConfig.simulationHz);
    // Desactivar parches DESPUÉS del loop: hacerlo antes deja un segundo ticker del reloj.
    this.patchRate = null;
  }
  /** Una cuenta cobra una sola vez por partida, aunque esté abierta en dos pestañas. */
  reward(summary: MatchSummary) {
    const paid = new Set<number>();
    const ranked = [...summary.players].sort((a, b) => rewardFor(b, summary.completed).total - rewardFor(a, summary.completed).total);
    for (const player of ranked) {
      const accountId = this.signedIn.get(player.id);
      if (accountId === undefined || paid.has(accountId) || !this.accounts) continue;
      paid.add(accountId);
      const { total, lines } = rewardFor(player, summary.completed);
      if (!total) continue;
      try {
        const balance = this.accounts.addCoins(accountId, total, `partida ${summary.mode}`);
        this.clients.find((client) => client.sessionId === player.id)?.send('reward', { total, lines, balance });
      } catch (error) { console.error('No se pudieron guardar las monedas.', error); }
    }
  }
  onAuth(client: Client, options: unknown, context: AuthContext): Guest {
    const parsed = guestSchema.safeParse(options);
    if (!parsed.success) throw new ServerError(400, 'Elige un nombre de 1 a 20 letras, números, espacios o guiones y una versión compatible.');
    if (!this.useLobby && parsed.data.mapId !== this.simulation.map.id) throw new ServerError(400, 'Esta sala usa otro mapa.');
    if (this.simulation.lobby?.ffa && this.simulation.lobby.phase !== 'lobby') throw new ServerError(400, 'La partida ya comenzó. Espera a la siguiente.');
    // En una sala con espera el modo se elige dentro, así que quien entra no necesita acertarlo.
    if (!this.useLobby && (parsed.data.mode ?? (isHuntMap(parsed.data.mapId) ? 'prop-hunt' : 'ffa')) !== (this.simulation.hunt ? 'prop-hunt' : 'ffa')) throw new ServerError(400, 'Esta sala usa otro modo de juego.');
    // La cookie de sesión viaja con la conexión: así se sabe a qué cuenta pagarle, sin confiar en lo que mande el cliente.
    const headers = context?.headers as unknown as { get?: (name: string) => string | null; cookie?: string } | undefined;
    const account = this.accounts?.accountFor(sessionToken(headers?.get ? headers.get('cookie') : headers?.cookie));
    if (account && client) this.signedIn.set(client.sessionId, account.id);
    return parsed.data;
  }
  onJoin(client: Client) {
    const guest = guestSchema.parse(client.auth);
    const accountId = this.signedIn.get(client.sessionId);
    const bought = accountId !== undefined && this.accounts ? this.accounts.purchases(accountId) : null;
    // Con cuenta, el godín entra solo con las piezas que tiene (el cliente no decide eso).
    const player = this.simulation.addPlayer(client.sessionId, guest.name, bought ? restrictLook(guest.appearance ?? defaultCharacterLook, bought) : guest.appearance);
    // En salas, una cuenta elige entre lo gratis y lo que compró. Los invitados (que no pueden ganar clips) entre todo.
    if (this.useLobby) {
      this.simulation.setOwned(player.id, bought ? weaponSlots.filter((id) => freeWeapons.includes(id) || bought.includes(id)) : undefined);
    }
    this.gates.set(client.sessionId, new InputGate());
  }
  onDrop(client: Client) {
    const gate = this.gates.get(client.sessionId);
    this.simulation.setConnected(client.sessionId, false, gate?.lastSequence);
    gate?.clear();
    this.allowReconnection(client, this.reconnectionSeconds);
  }
  onReconnect(client: Client) { this.simulation.setConnected(client.sessionId, true); this.gates.get(client.sessionId)?.clear(); }
  onLeave(client: Client) { this.simulation.removePlayer(client.sessionId); this.gates.delete(client.sessionId); this.signedIn.delete(client.sessionId); }
  onDispose() { this.gates.clear(); this.simulation.players.clear(); }
  snapshot(): ArenaSnapshot {
    return { version: networkConfig.protocolVersion, tick: this.simulation.tick, mapId: this.simulation.map.id, mapState: structuredClone(this.simulation.environment.state), grenades: structuredClone(this.simulation.grenades.list), vests: this.simulation.vests.list(), mugs: this.simulation.mugs.list(), medkits: this.simulation.medkits.list(), jugs: this.simulation.jugs.list(), ...(this.simulation.hunt ? { hunt: { ...this.simulation.hunt.state } } : {}), ...(this.simulation.lobby ? { lobby: structuredClone(this.simulation.lobby) } : {}), players: this.simulation.snapshot(),
      metrics: { simulationMs: this.simulationMs, tickRate: this.tickRate, rejectedInputs: [...this.gates.values()].reduce((sum, gate) => sum + gate.rejected, 0) } };
  }
}
