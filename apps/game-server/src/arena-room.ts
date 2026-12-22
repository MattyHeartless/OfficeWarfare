import { randomInt } from 'node:crypto';
import { isHuntMap } from '@office/game-config/maps';
import { Room, ServerError } from '@colyseus/core';
import type { Client, AuthContext } from '@colyseus/core';
import { ArenaSimulation } from '@office/simulation';
import { guestSchema } from '@office/protocol';
import { pingSchema, lobbyMessageSchema, chatSendSchema, kickMessageSchema } from '@office/protocol';
import type { KickPoll, KickResult } from '@office/protocol';
import { KickVote } from './kick-vote.js';
import type { KickOutcome } from './kick-vote.js';
import { ChatLimiter, cleanChat } from './chat.js';
import type { RoomListing } from './rooms.js';
import type { ArenaSnapshot, Guest, PlayerInput } from '@office/protocol';
import { kickConfig, networkConfig, roomConfig } from '@office/game-config';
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
  private chatLimits = new Map<string, ChatLimiter>();
  /** Expulsar por votación: quién puede proponer, cómo se cuenta y a quién no se deja volver a entrar un rato. */
  private readonly kick = new KickVote();
  private readonly banned = new Map<string, number>();
  private lastPoll = '';
  /** Nombre que sale en la lista de salas. */
  private listingName = 'Sala';
  private lastListing = '';
  private simulationMs = 0;
  private tickRate: number = networkConfig.simulationHz;
  private rateStart = performance.now();
  private rateTicks = 0;
  onCreate(options: unknown) {
    const creator = guestSchema.parse(options);
    this.simulation = new ArenaSimulation(creator.mapId, randomInt(2 ** 31), this.useLobby);
    this.listingName = creator.roomName ?? `Sala de ${creator.name}`;
    this.metadata = this.listing();
    this.maxClients = this.simulation.lobby?.maxPlayers ?? networkConfig.defaultPlayers;
    if (creator.solo && this.useLobby) { this.simulation.setSolo(); this.maxClients = 1; void this.setPrivate(true); }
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
      else if (message.type === 'again') this.simulation.again(client.sessionId);
      else if (message.type === 'stop') this.simulation.stop(client.sessionId);
      else if (message.type === 'max-players') { this.simulation.setMaxPlayers(client.sessionId, message.maxPlayers); this.maxClients = this.simulation.lobby?.maxPlayers ?? this.maxClients; }
      else this.simulation.start(client.sessionId);
    });
    this.onMessage('chat', (client, payload: unknown) => {
      // Solo en la sala de espera: durante la partida el teclado es de los controles.
      if (this.simulation.lobby?.phase !== 'lobby') return;
      const parsed = chatSendSchema.safeParse(payload);
      if (!parsed.success) { client.send('notice', { type: 'notice', code: 'invalid-input' }); return; }
      const text = cleanChat(parsed.data.text);
      if (!text) return;
      let limiter = this.chatLimits.get(client.sessionId);
      if (!limiter) { limiter = new ChatLimiter(); this.chatLimits.set(client.sessionId, limiter); }
      if (!limiter.allow(performance.now())) return;
      // El nombre sale de la entrada validada del servidor, nunca del mensaje.
      this.broadcast('chat', { type: 'chat', id: client.sessionId, name: guestSchema.parse(client.auth).name, text });
    });
    this.onMessage('kick', (client, payload: unknown) => {
      const parsed = kickMessageSchema.safeParse(payload);
      if (!parsed.success) { client.send('notice', { type: 'notice', code: 'invalid-input' }); return; }
      this.handleKick(client, parsed.data);
    });
    this.onMessage('ping', (client, payload: unknown) => { const parsed = pingSchema.safeParse(payload); if (parsed.success) client.send('pong', parsed.data); });
    this.onMessage('*', (client) => { client.send('notice', { type: 'notice', code: 'invalid-input' }); });
    this.setFixedTimestep(() => {
      const start = performance.now();
      const inputs = new Map<string, PlayerInput>();
      for (const [id, gate] of this.gates) { const next = gate.next(); if (next) inputs.set(id, next); }
      this.simulation.step(inputs);
      if (this.kick.poll) this.checkKick();
      if (this.simulation.matchSummary) { const summary = this.simulation.matchSummary; this.simulation.matchSummary = null; this.reward(summary); }
      this.simulationMs = performance.now() - start; this.rateTicks++;
      if (start - this.rateStart >= 1000) { this.tickRate = this.rateTicks * 1000 / (start - this.rateStart); this.rateTicks = 0; this.rateStart = start; }
      if (this.simulation.tick % (networkConfig.simulationHz / networkConfig.snapshotHz) === 0) this.broadcast('snapshot', this.snapshot());
      // La lista de salas se pone al día solo cuando cambia algo (se revisa dos veces por segundo).
      if (this.simulation.tick % (networkConfig.simulationHz / 2) === 0) this.publishListing();
    }, networkConfig.simulationHz);
    // Desactivar parches DESPUÉS del loop: hacerlo antes deja un segundo ticker del reloj.
    this.patchRate = null;
  }
  /** Quienes pueden votar: los conectados, sin contar a quien se quiere expulsar. */
  private voters(targetId: string) { return [...this.simulation.players.values()].filter((p) => p.connected && !p.bot && p.id !== targetId).map((p) => p.id); }
  private deny(client: Client, text: string) { const result: KickResult = { type: 'kick-result', outcome: 'denied', targetName: '', text }; client.send('kick-result', result); }
  private handleKick(client: Client, message: ReturnType<typeof kickMessageSchema.parse>) {
    const lobby = this.simulation.lobby, now = Date.now();
    if (!lobby || !this.useLobby) return;
    if (message.type === 'vote') {
      const poll = this.kick.poll;
      if (poll && this.kick.vote(client.sessionId, message.yes, this.voters(poll.targetId))) this.checkKick();
      return;
    }
    // Solo quien creó la sala propone.
    if (lobby.host !== client.sessionId) { this.deny(client, 'Solo quien creó la sala puede proponer expulsar.'); return; }
    const target = this.simulation.players.get(message.targetId);
    if (!target || target.bot) { this.deny(client, 'Esa persona ya no está en la sala.'); return; }
    const by = this.simulation.players.get(client.sessionId);
    if (!by) return;
    const started = this.kick.start({ id: by.id, name: by.name }, { id: target.id, name: target.name }, this.voters(target.id), now);
    if (started === 'busy') this.deny(client, 'Ya hay una votación en curso.');
    else if (started === 'cooldown') this.deny(client, 'Espera unos segundos antes de proponer otra votación.');
    else if (started === 'bad-target') this.deny(client, 'No puedes proponer expulsarte a ti.');
    else this.checkKick();
  }
  /** Revisa la votación en curso: cierra si ya hay resultado y avisa a la sala cuando algo cambia. */
  private checkKick() {
    const poll = this.kick.poll;
    if (!poll) return;
    const now = Date.now();
    // Si quien iba a ser expulsado ya se fue, no hay nada que votar.
    if (!this.simulation.players.has(poll.targetId)) { this.kick.close('cancelled', now); this.broadcastResult('cancelled', poll.targetName); this.publishPoll(); return; }
    const voters = this.voters(poll.targetId), outcome = this.kick.verdict(voters, now);
    if (outcome) { this.finishKick(outcome, poll.targetId, poll.targetName); this.publishPoll(); return; }
    this.publishPoll();
  }
  private publishPoll() {
    const poll = this.kick.poll;
    let view: KickPoll | null = null;
    if (poll) {
      const tally = this.kick.tally(this.voters(poll.targetId));
      view = { targetId: poll.targetId, targetName: poll.targetName, byName: poll.byName, yes: tally.yes, no: tally.no, needed: tally.needed,
        voted: [...poll.votes.keys()], seconds: Math.max(0, Math.min(kickConfig.voteSeconds, Math.ceil((poll.endsAt - Date.now()) / 1000))) };
    }
    const text = JSON.stringify(view);
    if (text === this.lastPoll) return;
    this.lastPoll = text;
    this.broadcast('kick-poll', { type: 'kick-poll', poll: view });
  }
  private broadcastResult(outcome: KickResult['outcome'], targetName: string) { this.broadcast('kick-result', { type: 'kick-result', outcome, targetName } satisfies KickResult); }
  private finishKick(outcome: KickOutcome, targetId: string, targetName: string) {
    this.broadcastResult(outcome, targetName);
    if (outcome !== 'kicked') return;
    const accountId = this.signedIn.get(targetId), until = Date.now() + kickConfig.banSeconds * 1000;
    if (accountId !== undefined) this.banned.set(`cuenta:${accountId}`, until);
    this.banned.set(`nombre:${targetName.toLowerCase()}`, until);
    const client = this.clients.find((c) => c.sessionId === targetId);
    client?.send('kicked', { type: 'kicked' });
    client?.leave(4000);
  }
  private isBanned(accountId: number | undefined, name: string) {
    const now = Date.now();
    for (const [key, until] of this.banned) if (until <= now) this.banned.delete(key);
    return (accountId !== undefined && this.banned.has(`cuenta:${accountId}`)) || this.banned.has(`nombre:${name.toLowerCase()}`);
  }
  /** Lo que la lista de salas muestra de esta sala. */
  private listing(): RoomListing {
    const lobby = this.simulation.lobby;
    return { name: this.listingName, host: lobby ? this.simulation.players.get(lobby.host)?.name ?? '' : '', mode: this.simulation.hunt ? 'prop-hunt' : this.simulation.payroll ? 'payroll' : 'ffa', mapId: this.simulation.map.id, phase: lobby?.phase ?? 'lobby' };
  }
  private publishListing() {
    const next = this.listing(), text = JSON.stringify(next);
    if (text === this.lastListing) return;
    this.lastListing = text;
    this.setMetadata(next).catch((error: unknown) => console.warn('No se pudo actualizar la lista de salas.', error instanceof Error ? error.message : error));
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
    // En una sala con espera el modo se elige dentro, así que quien entra no necesita acertarlo.
    if (!this.useLobby && (parsed.data.mode ?? (isHuntMap(parsed.data.mapId) ? 'prop-hunt' : 'ffa')) !== (this.simulation.hunt ? 'prop-hunt' : 'ffa')) throw new ServerError(400, 'Esta sala usa otro modo de juego.');
    // La cookie de sesión viaja con la conexión: así se sabe a qué cuenta pagarle, sin confiar en lo que mande el cliente.
    const headers = context?.headers as unknown as { get?: (name: string) => string | null; cookie?: string } | undefined;
    const account = this.accounts?.accountFor(sessionToken(headers?.get ? headers.get('cookie') : headers?.cookie));
    if (this.isBanned(account?.id, parsed.data.name)) throw new ServerError(403, 'Te expulsaron de esta sala por votación. Intenta de nuevo en unos minutos.');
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
    // Si la conexión se cortó antes de terminar de entrar, Colyseus rechaza la espera: sin este catch el proceso entero se caía.
    this.allowReconnection(client, this.reconnectionSeconds).catch(() => { this.onLeave(client); });
  }
  onReconnect(client: Client) { this.simulation.setConnected(client.sessionId, true); this.gates.get(client.sessionId)?.clear(); }
  onLeave(client: Client) { this.simulation.removePlayer(client.sessionId); this.gates.delete(client.sessionId); this.signedIn.delete(client.sessionId); this.chatLimits.delete(client.sessionId); if (this.kick.poll) this.checkKick(); }
  onDispose() { this.gates.clear(); this.simulation.players.clear(); }
  snapshot(): ArenaSnapshot {
    return { version: networkConfig.protocolVersion, tick: this.simulation.tick, mapId: this.simulation.map.id, mapState: structuredClone(this.simulation.environment.state), grenades: structuredClone(this.simulation.grenades.list), rockets: this.simulation.rockets.list, vests: this.simulation.vests.list(), mugs: this.simulation.mugs.list(), medkits: this.simulation.medkits.list(), jugs: this.simulation.jugs.list(), snipers: this.simulation.snipers.list(), bazookas: this.simulation.bazookas.list(), ...(this.simulation.hunt ? { hunt: { ...this.simulation.hunt.state } } : {}), ...(this.simulation.payroll ? { payroll: structuredClone(this.simulation.payroll.state) } : {}), ...(this.simulation.lobby ? { lobby: structuredClone(this.simulation.lobby) } : {}), players: this.simulation.snapshot(),
      metrics: { simulationMs: this.simulationMs, tickRate: this.tickRate, rejectedInputs: [...this.gates.values()].reduce((sum, gate) => sum + gate.rejected, 0) } };
  }
}
