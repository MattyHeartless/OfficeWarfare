import { randomInt } from 'node:crypto';
import { Room, ServerError } from '@colyseus/core';
import type { Client, AuthContext } from '@colyseus/core';
import { ArenaSimulation } from '@office/simulation';
import { guestSchema } from '@office/protocol';
import { pingSchema, lobbyMessageSchema } from '@office/protocol';
import type { ArenaSnapshot, Guest, PlayerInput } from '@office/protocol';
import { networkConfig, roomConfig } from '@office/game-config';
import { InputGate } from './input-gate.js';

export class ArenaRoom extends Room {
  simulation = new ArenaSimulation();
  readonly gates = new Map<string, InputGate>();
  reconnectionSeconds: number = roomConfig.reconnectSeconds;
  useLobby = true;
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
      this.simulationMs = performance.now() - start; this.rateTicks++;
      if (start - this.rateStart >= 1000) { this.tickRate = this.rateTicks * 1000 / (start - this.rateStart); this.rateTicks = 0; this.rateStart = start; }
      if (this.simulation.tick % (networkConfig.simulationHz / networkConfig.snapshotHz) === 0) this.broadcast('snapshot', this.snapshot());
    }, networkConfig.simulationHz);
    // Desactivar parches DESPUÉS del loop: hacerlo antes deja un segundo ticker del reloj.
    this.patchRate = null;
  }
  onAuth(_client: Client, options: unknown, _context: AuthContext): Guest {
    const parsed = guestSchema.safeParse(options);
    if (!parsed.success) throw new ServerError(400, 'Elige un nombre de 1 a 20 letras, números, espacios o guiones y una versión compatible.');
    if ((!this.useLobby || this.simulation.hunt) && parsed.data.mapId !== this.simulation.map.id) throw new ServerError(400, 'Esta sala usa otro mapa.');
    if (this.simulation.lobby?.ffa && this.simulation.lobby.phase !== 'lobby') throw new ServerError(400, 'La partida ya comenzó. Espera a la siguiente.');
    if ((parsed.data.mode ?? (parsed.data.mapId === 'office-tower-props' ? 'prop-hunt' : 'ffa')) !== (this.simulation.hunt ? 'prop-hunt' : 'ffa')) throw new ServerError(400, 'Esta sala usa otro modo de juego.');
    return parsed.data;
  }
  onJoin(client: Client) {
    const guest = guestSchema.parse(client.auth);
    this.simulation.addPlayer(client.sessionId, guest.name, guest.appearance);
    this.gates.set(client.sessionId, new InputGate());
  }
  onDrop(client: Client) {
    const gate = this.gates.get(client.sessionId);
    this.simulation.setConnected(client.sessionId, false, gate?.lastSequence);
    gate?.clear();
    this.allowReconnection(client, this.reconnectionSeconds);
  }
  onReconnect(client: Client) { this.simulation.setConnected(client.sessionId, true); this.gates.get(client.sessionId)?.clear(); }
  onLeave(client: Client) { this.simulation.removePlayer(client.sessionId); this.gates.delete(client.sessionId); }
  onDispose() { this.gates.clear(); this.simulation.players.clear(); }
  snapshot(): ArenaSnapshot {
    return { version: networkConfig.protocolVersion, tick: this.simulation.tick, mapId: this.simulation.map.id, mapState: structuredClone(this.simulation.environment.state), grenades: structuredClone(this.simulation.grenades.list), vests: this.simulation.vests.list(), mugs: this.simulation.mugs.list(), medkits: this.simulation.medkits.list(), ...(this.simulation.hunt ? { hunt: { ...this.simulation.hunt.state } } : {}), ...(this.simulation.lobby ? { lobby: structuredClone(this.simulation.lobby) } : {}), players: this.simulation.snapshot(),
      metrics: { simulationMs: this.simulationMs, tickRate: this.tickRate, rejectedInputs: [...this.gates.values()].reduce((sum, gate) => sum + gate.rejected, 0) } };
  }
}
