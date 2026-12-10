import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto';
import { applyCommand, createGame, pendingDeadline, tick, viewFor } from '@masoi/engine';
import type { EngineResult, GameEvent, GameState } from '@masoi/engine';
import { defaultSettings, MAX_ROOM_PLAYERS, presetFor, randomRoleSet, roleCounts, roleSetupIssues, ROOM_CODE_ALPHABET, validateSettings } from '@masoi/shared';
import type {
  ChatChannel, ClientCommand, ClientMessage, Command, GameSettings, IceServer, PlayerId, PlayerView, RejectCode, ServerMessage,
} from '@masoi/shared';
import { BotManager, botDecision, seededNumber } from './bots.js';
import type { BotDelay, BotSchedule } from './bots.js';
import { RoomStore } from './store.js';
import type { RoomData, RoomMeta, RoomSeat } from './store.js';
import { iceServersFromEnv, voiceChannelFor } from './voice.js';

const IDLE_MS = 24 * 60 * 60 * 1000;
const MAX_TIMER_MS = 2 ** 31 - 1;

interface Binding { room: Room; playerId: PlayerId }

export interface RoomPeer {
  binding?: Binding;
  send(message: ServerMessage): void;
  replace(): void;
}

interface Room {
  data: RoomData;
  peers: Map<PlayerId, RoomPeer>;
  chatLimits: Map<PlayerId, TokenBucket>;
  voice: Map<PlayerId, Extract<ServerMessage, { type: 'VOICE_CHANNEL' }>>;
  queue: Promise<void>;
  processingAt?: number;
  timer?: NodeJS.Timeout;
  bots: BotManager;
}

interface CommitOptions {
  events?: GameEvent[];
  roomEvent?: string;
  notify?: boolean;
  touch?: boolean;
}

export interface RoomOptions {
  botDelayMs?: BotDelay;
  hostGraceMs?: number;
  seed?: (code: string) => string;
  onError?: (error: unknown) => void;
}

export class TokenBucket {
  private tokens: number;
  private at = 0;

  constructor(private readonly capacity: number, private readonly perSecond: number) {
    this.tokens = capacity;
  }

  take(now: number): boolean {
    now = Math.max(now, this.at);
    this.tokens = Math.min(this.capacity, this.tokens + (now - this.at) * this.perSecond / 1000);
    this.at = now;
    if (this.tokens < 1) return false;
    this.tokens--;
    return true;
  }
}

function sessionHash(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function reject(peer: RoomPeer, error: RejectCode, message: string): void {
  peer.send({ type: 'REJECTED', error, message });
}

export class RoomManager {
  private readonly rooms = new Map<string, Room>();
  private readonly botDelay: BotDelay;
  private readonly hostGrace: number;
  private readonly makeSeed: (code: string) => string;
  private readonly onError: (error: unknown) => void;
  private readonly iceServers: IceServer[];
  private closing = false;

  constructor(private readonly store: RoomStore, options: RoomOptions) {
    this.botDelay = options.botDelayMs ?? [450, 1200];
    this.hostGrace = options.hostGraceMs ?? 60_000;
    this.makeSeed = options.seed ?? (() => randomBytes(32).toString('hex'));
    this.onError = options.onError ?? console.error;
    this.iceServers = iceServersFromEnv();
    const now = Date.now();
    for (const data of store.load(now - IDLE_MS)) {
      const room = this.register(data);
      this.runAtCurrentTime(room, () => {
        if (!this.advanceClock(room, false)) return;
        const disconnected = room.data.meta.seats.filter((seat) => !seat.isBot && seat.disconnectedAt === null);
        this.disconnectSeats(room, disconnected.map(({ id }) => id), { notify: false, touch: false });
      });
    }
    for (const room of this.rooms.values()) this.schedule(room);
  }

  async receive(peer: RoomPeer, message: ClientMessage): Promise<void> {
    if (this.closing) return;
    if (message.type === 'CREATE_ROOM' || message.type === 'JOIN_ROOM' || message.type === 'RECONNECT') {
      if (peer.binding) return reject(peer, 'INVALID_COMMAND', 'Bạn đang ở trong một phòng.');
      if (message.type === 'CREATE_ROOM') return this.create(peer, message.name);
      if (message.type === 'JOIN_ROOM') return this.join(peer, message.code, message.name);
      return this.reconnect(peer, message.sessionToken);
    }
    const binding = peer.binding;
    if (!binding) return reject(peer, 'SESSION_INVALID', 'Hãy vào phòng hoặc kết nối lại trước.');

    await this.enqueue(binding.room, () => {
      const { room, playerId } = binding;
      if (room.peers.get(playerId) !== peer) return;
      // The minimum call boundary wakes the sequencer without closing an unfinished call.
      const deadline = room.data.state?.deadline ?? null;
      const expired = deadline !== null && this.time(room) >= deadline;
      if (!this.advanceClock(room)) return;
      if (message.type === 'COMMAND' && expired) {
        return reject(peer, 'DEADLINE_PASSED', 'Thời gian đã hết.');
      }
      this.handle(room, playerId, peer, message);
    });
  }

  async disconnect(peer: RoomPeer): Promise<void> {
    const binding = peer.binding;
    if (!binding) return;
    const { room, playerId } = binding;
    await this.enqueue(room, () => {
      if (room.peers.get(playerId) !== peer || !this.advanceClock(room)) return;
      this.disconnectSeats(room, [playerId], { notify: false });
      this.unbind(room, playerId);
      this.publish(room);
    });
  }

  async close(): Promise<void> {
    this.closing = true;
    for (const room of this.rooms.values()) this.stopTimers(room);
    await Promise.all([...this.rooms.values()].map((room) => room.queue));
    try {
      for (const room of this.rooms.values()) {
        this.runAtCurrentTime(room, () => {
          if (this.advanceClock(room, false)) {
            this.disconnectSeats(room, [...room.peers.keys()], { notify: false, touch: false });
          }
        });
      }
    } finally {
      this.store.close();
    }
  }

  private register(data: RoomData): Room {
    const room: Room = {
      data, peers: new Map(), chatLimits: new Map(), voice: new Map(), queue: Promise.resolve(),
      bots: new BotManager(this.botDelay, data.meta.seed),
    };
    this.rooms.set(data.code, room);
    return room;
  }

  private time(room: Room): number {
    return room.processingAt ?? Math.max(Date.now(), room.data.updatedAt, room.data.state?.now ?? 0);
  }

  private runAtCurrentTime(room: Room, operation: () => void): void {
    // Deadline checks and the resulting commands use the same time inside the queue.
    room.processingAt = this.time(room);
    try {
      operation();
    } finally {
      delete room.processingAt;
    }
  }

  private enqueue(room: Room, operation: () => void): Promise<void> {
    const next = room.queue.then(() => {
      if (!this.closing && this.rooms.get(room.data.code) === room) this.runAtCurrentTime(room, operation);
    });
    room.queue = next.catch(() => {});
    return next;
  }

  private create(peer: RoomPeer, name: string): void {
    let code: string;
    do {
      code = Array.from({ length: 6 }, () => ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)]!).join('');
    } while (this.rooms.has(code));

    const { seat, token } = this.newSession(name);
    const now = Date.now();
    const data: RoomData = {
      code, state: null, updatedAt: now,
      meta: {
        hostId: seat.id, hostAssignedAt: now, settings: defaultSettings(), seats: [seat], seed: this.makeSeed(code),
        gameNumber: 0, botRandomCounter: 0,
      },
    };
    this.store.save(data, [], { type: 'ROOM_CREATED', at: now });
    const room = this.register(data);
    this.bind(room, seat.id, peer, token);
    this.publish(room);
  }

  private async join(peer: RoomPeer, rawCode: string, name: string): Promise<void> {
    const room = this.rooms.get(rawCode.trim().toUpperCase());
    if (!room) return reject(peer, 'ROOM_NOT_FOUND', 'Không tìm thấy phòng.');
    await this.enqueue(room, () => {
      if (!this.advanceClock(room)) return reject(peer, 'ROOM_NOT_FOUND', 'Không tìm thấy phòng.');
      if (room.data.state) return reject(peer, 'INVALID_PHASE', 'Trận đã bắt đầu. Hãy kết nối lại bằng phiên của bạn.');
      if (room.data.meta.seats.length >= MAX_ROOM_PLAYERS) return reject(peer, 'ROOM_FULL', 'Phòng đã đủ 30 người chơi.');
      const { seat, token } = this.newSession(name);
      const meta = { ...room.data.meta, seats: [...room.data.meta.seats, seat] };
      this.commit(room, meta, null, { roomEvent: 'PLAYER_JOINED', notify: false });
      this.bind(room, seat.id, peer, token);
      this.publish(room);
    });
  }

  private async reconnect(peer: RoomPeer, token: string): Promise<void> {
    const hash = sessionHash(token);
    const room = [...this.rooms.values()].find(({ data }) => data.meta.seats.some(({ sessionHash }) => sessionHash === hash));
    if (!room) return reject(peer, 'SESSION_INVALID', 'Phiên kết nối không hợp lệ hoặc đã hết hạn.');
    await this.enqueue(room, () => {
      if (!this.advanceClock(room)) return reject(peer, 'SESSION_INVALID', 'Phiên kết nối đã hết hạn.');
      const seat = room.data.meta.seats.find(({ sessionHash }) => sessionHash === hash);
      if (!seat) return reject(peer, 'SESSION_INVALID', 'Phiên kết nối không hợp lệ hoặc đã hết hạn.');
      const meta = structuredClone(room.data.meta);
      meta.seats.find(({ id }) => id === seat.id)!.disconnectedAt = null;
      const { state, events } = this.connectionChanges(room, [seat.id], true);
      this.commit(room, meta, state, { events, roomEvent: 'PLAYER_RECONNECTED', notify: false });

      const old = this.unbind(room, seat.id);
      if (old) {
        old.replace();
        // Surviving peers must close the connection to the old renderer before negotiating with its replacement.
        this.publishVoice(room);
      }
      this.bind(room, seat.id, peer, token);
      this.publish(room);
    });
  }

  private newSession(name: string): { seat: RoomSeat; token: string } {
    const token = randomBytes(32).toString('base64url');
    return { token, seat: { id: randomUUID(), name: name.trim(), isBot: false, sessionHash: sessionHash(token), disconnectedAt: null } };
  }

  private bind(room: Room, playerId: PlayerId, peer: RoomPeer, sessionToken: string): void {
    room.peers.set(playerId, peer);
    peer.binding = { room, playerId };
    peer.send({ type: 'SESSION', code: room.data.code, playerId, sessionToken });
  }

  private unbind(room: Room, id: PlayerId): RoomPeer | undefined {
    const peer = room.peers.get(id);
    if (peer) delete peer.binding;
    room.peers.delete(id);
    room.voice.delete(id);
    return peer;
  }

  private disconnectSeats(room: Room, ids: PlayerId[], options?: Pick<CommitOptions, 'notify' | 'touch'>): void {
    if (!ids.length) return;
    const meta = structuredClone(room.data.meta);
    const now = this.time(room);
    for (const seat of meta.seats) {
      if (ids.includes(seat.id)) seat.disconnectedAt ??= now;
    }
    const { state, events } = this.connectionChanges(room, ids, false);
    this.commit(room, meta, state, { ...options, events, roomEvent: 'PLAYERS_DISCONNECTED' });
  }

  private connectionChanges(room: Room, ids: PlayerId[], connected: boolean, initial = room.data.state):
    { state: GameState | null; events: GameEvent[] } {
    let state = initial;
    const events: GameEvent[] = [];
    const now = this.time(room);
    for (const playerId of ids) {
      if (!state || state.phase === 'GAME_END') break;
      if (state.players.find(({ id }) => id === playerId)?.connected === connected) continue;
      const result = applyCommand(state, { type: 'SET_CONNECTED', actorId: 'HOST', playerId, connected }, { now });
      if (!result.ok) throw new Error(result.message);
      state = result.state;
      events.push(...result.events);
    }
    return { state, events };
  }

  private handle(
    room: Room, playerId: PlayerId, peer: RoomPeer,
    message: Exclude<ClientMessage, { type: 'CREATE_ROOM' | 'JOIN_ROOM' | 'RECONNECT' }>,
  ): void {
    const { state, meta } = room.data;
    if (message.type === 'LEAVE_ROOM') return this.leave(room, playerId);
    if (message.type === 'CHAT') return this.chat(room, playerId, peer, message.text.trim());
    if (message.type === 'VOICE_SIGNAL' || message.type === 'VOICE_STATE') return this.relayVoice(room, playerId, message);
    if (message.type === 'COMMAND') return this.engineCommand(room, playerId, message.command, peer);
    if (meta.hostId !== playerId) return reject(peer, 'FORBIDDEN', 'Chỉ chủ phòng có quyền thực hiện thao tác này.');
    if (message.type === 'RESTART_GAME') {
      if (state?.phase !== 'GAME_END') return reject(peer, 'INVALID_PHASE', 'Trận đấu hiện tại chưa kết thúc.');
      const next = { ...meta, seats: meta.seats.filter((seat) => seat.isBot || seat.sessionHash !== null) };
      if (message.toLobby) return this.commit(room, next, null, { roomEvent: 'LOBBY_REOPENED' });
      return this.startGame(room, next, peer);
    }
    if (state) return reject(peer, 'INVALID_PHASE', 'Thao tác này chỉ có thể thực hiện trong phòng chờ.');
    switch (message.type) {
      case 'START_GAME': return this.startGame(room, meta, peer);
      case 'REORDER_SEATS': {
        const next = message.playerIds.map((id) => meta.seats.find((seat) => seat.id === id));
        if (next.length !== meta.seats.length || new Set(next).size !== next.length || next.includes(undefined)) {
          return reject(peer, 'INVALID_TARGET', 'Thứ tự mới phải chứa mỗi ghế đúng một lần.');
        }
        return this.commit(room, { ...meta, seats: next as RoomSeat[] }, null, { roomEvent: 'SEATS_REORDERED' });
      }
      case 'ADD_BOT': {
        if (meta.seats.length >= MAX_ROOM_PLAYERS) return reject(peer, 'ROOM_FULL', 'Phòng đã đủ 30 người chơi.');
        let number = 1;
        while (meta.seats.some(({ name }) => name === 'Máy ' + number)) number++;
        const seat: RoomSeat = {
          id: randomUUID(), name: message.name?.trim() ?? 'Máy ' + number,
          isBot: true, sessionHash: null, disconnectedAt: null,
        };
        return this.commit(room, { ...meta, seats: [...meta.seats, seat] }, null, { roomEvent: 'BOT_ADDED' });
      }
      case 'REMOVE_BOT':
      case 'KICK_PLAYER': {
        const target = meta.seats.find(({ id }) => id === message.playerId);
        if (!target || target.id === playerId || target.isBot !== (message.type === 'REMOVE_BOT')) {
          return reject(peer, 'INVALID_TARGET', 'Không thể xóa ghế đã chọn.');
        }
        return this.leave(room, target.id, 'KICKED');
      }
      case 'UPDATE_SETTINGS': return this.updateSettings(room, message.settings, peer);
      case 'SET_ROLES': return this.updateSettings(room, { ...meta.settings, roleMode: 'CUSTOM', roles: roleCounts(message.roles) }, peer);
      case 'APPLY_PRESET': {
        const roles = presetFor(message.playerCount ?? meta.seats.length);
        if (!roles) return reject(peer, 'INVALID_SETUP', 'Cần ít nhất bốn người để dùng bộ vai gợi ý.');
        return this.updateSettings(room, { ...meta.settings, roleMode: 'CUSTOM', roles }, peer);
      }
    }
  }

  private updateSettings(room: Room, settings: GameSettings, peer: RoomPeer): void {
    const issues = validateSettings(settings);
    if (issues.length) return reject(peer, 'INVALID_SETUP', issues.map(({ message }) => message).join(' '));
    this.commit(room, { ...room.data.meta, settings }, null, { roomEvent: 'SETTINGS_CHANGED' });
  }

  private startGame(room: Room, meta: RoomMeta, peer: RoomPeer): void {
    const gameNumber = meta.gameNumber + 1;
    const seed = gameNumber === 1 ? meta.seed : meta.seed + ':' + gameNumber;
    let draw = 0;
    // Random mode draws a fresh balanced role set for every game; the engine then deals it at random.
    const settings = meta.settings.roleMode === 'RANDOM'
      ? { ...meta.settings, roles: randomRoleSet(meta.seats.length, () => seededNumber(seed + ':roles', draw++)) }
      : meta.settings;
    const result = createGame({
      gameId: randomUUID(), seed,
      settings, now: this.time(room),
      seats: meta.seats.map((seat) => ({
        id: seat.id, name: seat.name, isBot: seat.isBot, connected: seat.disconnectedAt === null,
      })),
    });
    if (!result.ok) return reject(peer, result.error, result.message);
    this.commit(room, { ...meta, gameNumber, botRandomCounter: 0 }, result.state, { events: result.events });
  }

  private engineCommand(room: Room, playerId: PlayerId, command: ClientCommand, peer?: RoomPeer, meta = room.data.meta): void {
    const { state } = room.data;
    if (!state) {
      if (peer) reject(peer, 'INVALID_PHASE', 'Trận đấu chưa bắt đầu.');
      return;
    }
    const hostCommand = command.type === 'START_VOTING' || command.type === 'REMOVE_PLAYER';
    if (hostCommand && playerId !== meta.hostId) {
      if (peer) reject(peer, 'FORBIDDEN', 'Chỉ chủ phòng có quyền thực hiện thao tác này.');
      return;
    }
    const result = applyCommand(state, { ...command, actorId: hostCommand ? 'HOST' : playerId }, { now: this.time(room) });
    if (!result.ok) {
      if (peer) reject(peer, result.error, result.message);
      else if (result.error !== 'DEADLINE_PASSED') this.onError(new Error(result.message));
      return;
    }
    if (hostCommand && command.type === 'REMOVE_PLAYER' && command.playerId === meta.hostId) {
      meta = { ...meta, hostId: this.nextHost(meta, result.state) };
    }
    this.commit(room, meta, result.state, { events: result.events, touch: peer !== undefined });
  }

  private leave(room: Room, playerId: PlayerId, reason: 'LEFT' | 'KICKED' = 'LEFT'): void {
    const meta = structuredClone(room.data.meta);
    let state = room.data.state;
    let events: GameEvent[] = [];
    const now = this.time(room);
    if (state && state.phase !== 'GAME_END') {
      const player = state.players.find(({ id }) => id === playerId)!;
      if (player.status === 'ALIVE' || state.resolution?.prompt?.playerId === playerId) {
        const command: Command = { type: 'REMOVE_PLAYER', actorId: 'HOST', playerId };
        const result = applyCommand(state, command, { now });
        if (!result.ok) throw new Error(result.message);
        state = result.state;
        events = result.events;
      }
      const changed = this.connectionChanges(room, [playerId], false, state);
      state = changed.state;
      events.push(...changed.events);
    }
    if (meta.hostId === playerId) meta.hostId = this.nextHost(meta, state);
    if (state) {
      const seat = meta.seats.find(({ id }) => id === playerId)!;
      seat.sessionHash = null;
      seat.disconnectedAt = now;
    } else {
      meta.seats = meta.seats.filter(({ id }) => id !== playerId);
    }
    this.commit(room, meta, state, { events, roomEvent: reason === 'LEFT' ? 'PLAYER_LEFT' : 'PLAYER_KICKED', notify: false });
    room.chatLimits.delete(playerId);
    this.unbind(room, playerId)?.send({ type: 'ROOM_LEFT', reason });
    this.publish(room);
  }

  private chat(room: Room, playerId: PlayerId, peer: RoomPeer, text: string): void {
    const { state, meta } = room.data;
    const now = this.time(room);
    let channel: ChatChannel = 'LOBBY';
    let audience = [...room.peers.keys()];
    if (state) {
      if (!state.settings.chatEnabled || state.phase === 'GAME_END') {
        return reject(peer, 'FORBIDDEN', 'Trò chuyện trong trận hiện không khả dụng.');
      }
      if (!state.players.some(({ id, status }) => id === playerId && status === 'ALIVE')) {
        return reject(peer, 'NOT_ALIVE', 'Chỉ người chơi còn sống được trò chuyện.');
      }
      const isNight = state.phase === 'NIGHT' || state.phase === 'NIGHT_DEATH_TRIGGERS';
      channel = isNight ? 'WOLF_PACK' : 'DAY';
      audience = audience.filter((id) => {
        if (!state.players.some((seat) => seat.id === id && seat.status === 'ALIVE')) return false;
        if (!isNight) return true;
        const view = viewFor(state, id);
        return view.kind === 'PLAYER' && view.wolfTeammates !== undefined
          && (state.settings.playMode !== 'ONLINE' || view.currentCall?.role === 'WEREWOLF');
      });
      if (!audience.includes(playerId)) return reject(peer, 'FORBIDDEN', 'Bạn không thể trò chuyện vào ban đêm.');
    }
    let limit = room.chatLimits.get(playerId);
    if (!limit) {
      limit = new TokenBucket(4, 1);
      room.chatLimits.set(playerId, limit);
    }
    if (!limit.take(now)) return reject(peer, 'RATE_LIMITED', 'Bạn đang gửi tin nhắn quá nhanh.');
    const name = meta.seats.find(({ id }) => id === playerId)!.name;
    this.commit(room, meta, state, { notify: false });
    this.schedule(room);
    for (const id of audience) room.peers.get(id)?.send({ type: 'CHAT', channel, playerId, name, text, at: now });
  }

  private nextHost(meta: RoomMeta, state: GameState | null): PlayerId | null {
    const from = meta.hostId;
    const index = meta.seats.findIndex(({ id }) => id === from);
    const ordered = [...meta.seats.slice(index + 1), ...meta.seats.slice(0, index + 1)];
    return ordered.find((seat) => seat.id !== from && !seat.isBot && seat.sessionHash !== null
      && (!state || state.players.some(({ id, status }) => id === seat.id && status === 'ALIVE')))?.id ?? null;
  }

  private hostDeadline(meta: RoomMeta): number | null {
    const host = meta.seats.find(({ id }) => id === meta.hostId);
    return host?.disconnectedAt == null ? null : Math.max(host.disconnectedAt, meta.hostAssignedAt) + this.hostGrace;
  }

  private commit(
    room: Room, meta: RoomMeta, state: GameState | null,
    { events, roomEvent, notify = true, touch = true }: CommitOptions = {},
  ): void {
    const now = this.time(room);
    if (meta.hostId === null) {
      const next = this.nextHost(meta, state);
      if (next !== null) meta = { ...meta, hostId: next };
    }
    const hostChanged = meta.hostId !== room.data.meta.hostId;
    if (hostChanged) meta = { ...meta, hostAssignedAt: now };
    const type = roomEvent ?? (hostChanged ? 'HOST_CHANGED' : undefined);
    const data = { code: room.data.code, meta, state, updatedAt: touch ? now : room.data.updatedAt };
    this.store.save(data, events, type ? { type, at: now } : undefined);
    room.data = data;
    if (notify) this.publish(room);
  }

  private publish(room: Room): void {
    this.broadcast(room);
    this.publishVoice(room);
    this.schedule(room);
  }

  private publishVoice(room: Room): void {
    if (this.closing) return;
    const ids = [...room.peers.keys()].sort();
    const channels = new Map(ids.map((id) => [id, voiceChannelFor(room.data, id)]));
    for (const id of ids) {
      const channel = channels.get(id) ?? null;
      const peers = channel ? ids.filter((other) => other !== id && channels.get(other) === channel) : [];
      const previous = room.voice.get(id);
      if (previous?.channel === channel && previous.peers.length === peers.length
        && previous.peers.every((peer, index) => peer === peers[index])) continue;
      const message = { type: 'VOICE_CHANNEL', channel, peers, iceServers: channel ? this.iceServers : [] } as const;
      room.voice.set(id, message);
      room.peers.get(id)?.send(message);
    }
  }

  private relayVoice(
    room: Room, playerId: PlayerId, message: Extract<ClientMessage, { type: 'VOICE_SIGNAL' | 'VOICE_STATE' }>,
  ): void {
    const audience = room.voice.get(playerId);
    if (!audience?.channel) return;
    if (message.type === 'VOICE_SIGNAL') {
      if (audience.peers.includes(message.to)) {
        room.peers.get(message.to)?.send({ type: 'VOICE_SIGNAL', from: playerId, data: message.data });
      }
    } else {
      const { speaking, muted } = message;
      for (const id of audience.peers) {
        room.peers.get(id)?.send({ type: 'VOICE_PEER_STATE', playerId, speaking: speaking && !muted, muted });
      }
    }
  }

  private broadcast(room: Room): void {
    if (this.closing) return;
    const { code, meta, state } = room.data;
    if (!state) {
      const view = {
        code, hostId: meta.hostId, settings: meta.settings,
        setupIssues: roleSetupIssues(meta.settings.roles, meta.seats.length, meta.settings.roleMode),
        seats: meta.seats.map(({ id, name, isBot, disconnectedAt }, seat) => ({
          id, name, isBot, seat, connected: disconnectedAt === null,
        })),
      };
      for (const peer of room.peers.values()) peer.send({ type: 'LOBBY', view });
      return;
    }
    for (const [id, peer] of room.peers) {
      const roomHost = id === meta.hostId;
      peer.send({ type: 'VIEW', view: viewFor(state, id), roomHost });
      if (roomHost && state.phase !== 'GAME_END') {
        peer.send({ type: 'VIEW', view: viewFor(state, 'HOST'), audience: 'HOST' });
      }
    }
  }

  private advanceClock(room: Room, notify = true): boolean {
    const now = this.time(room);
    const { state, updatedAt, meta } = room.data;
    if (updatedAt + IDLE_MS <= now) {
      this.store.remove(room.data.code);
      this.stopTimers(room);
      this.rooms.delete(room.data.code);
      for (const id of room.peers.keys()) this.unbind(room, id)?.send({ type: 'ROOM_LEFT', reason: 'EXPIRED' });
      return false;
    }

    const deadline = state && pendingDeadline(state);
    if (state && deadline !== null && now >= deadline) {
      const result = tick(state, { now });
      if (!result.ok) throw new Error(result.message);
      this.commit(room, meta, result.state, { events: result.events, notify, touch: false });
    }
    const hostDeadline = this.hostDeadline(room.data.meta);
    if (hostDeadline !== null && now >= hostDeadline) {
      const next = this.nextHost(room.data.meta, room.data.state);
      if (next !== null) {
        this.commit(room, { ...room.data.meta, hostId: next }, room.data.state, { notify, touch: false });
      }
    }
    return true;
  }

  private schedule(room: Room, minimumDelay = 0): void {
    if (this.closing) return;
    clearTimeout(room.timer);
    const { updatedAt, state, meta } = room.data;
    const now = Math.max(this.time(room), Date.now());
    const deadlines = [updatedAt + IDLE_MS];
    const game = state && pendingDeadline(state);
    if (game !== null) deadlines.push(game);
    const host = this.hostDeadline(meta);
    if (host !== null && this.nextHost(meta, state) !== null) deadlines.push(host);
    const wait = Math.min(MAX_TIMER_MS, Math.max(minimumDelay, Math.min(...deadlines) - now));
    room.timer = setTimeout(() => {
      void this.enqueue(room, () => {
        const previous = room.data;
        if (this.advanceClock(room) && room.data === previous) this.schedule(room);
      }).catch((error: unknown) => {
        this.onError(error);
        this.schedule(room, 1000);
      });
    }, wait);
    room.timer.unref();

    const actionable = new Map<PlayerId, BotSchedule>();
    if (state && state.phase !== 'GAME_END') {
      meta.seats.forEach((seat, index) => {
        if (!seat.isBot) return;
        const action = this.botAction(room, viewFor(state, seat.id), seat.id, index);
        if (action) actionable.set(seat.id, action);
      });
    }
    room.bots.sync(actionable, now, (id, callId) => this.enqueue(room, () => this.runBot(room, id, callId)).catch((error: unknown) => {
      room.bots.complete(id);
      this.onError(error);
    }));
  }

  private botAction(room: Room, view: PlayerView, id: PlayerId, index: number) {
    const { seed, gameNumber } = room.data.meta;
    const reveal = view.kind === 'PLAYER' && !!view.canRevealRole
      && seededNumber(seed + ':mayor:' + gameNumber + ':' + index + ':' + view.phase, view.round) < 0.12;
    const decide = botDecision(view, reveal);
    if (!decide) return undefined;
    const state = room.data.state!;
    if (view.kind === 'PLAYER' && view.currentCall) return { decide, call: view.currentCall };
    if (reveal || view.kind !== 'PLAYER' || view.currentTask.kind !== 'DISCUSSION' || view.deadline === null) {
      return { decide };
    }
    const humans = state.players.filter((player) => !player.isBot && player.status === 'ALIVE');
    const readyHumans = humans.filter((player) => state.readyIds.includes(player.id)).length;
    const humansReady = humans.length > 0 && readyHumans * 2 >= humans.length;
    return { decide, readyAt: room.bots.discussionReadyAt(id, view.gameId, view.deadline,
      state.settings.discussionSeconds, humansReady) };
  }

  private runBot(room: Room, id: PlayerId, callId?: string): void {
    const active = this.advanceClock(room);
    room.bots.complete(id);
    if (!active || !room.data.state) return;
    const index = room.data.meta.seats.findIndex((seat) => seat.id === id && seat.isBot);
    if (index < 0) return;
    const view = viewFor(room.data.state, id);
    if (callId !== (view.kind === 'PLAYER' ? view.currentCall?.callId : undefined)) {
      this.schedule(room);
      return;
    }
    const action = this.botAction(room, view, id, index);
    if (!action) return;
    if (action.readyAt !== undefined && action.readyAt > this.time(room)) {
      this.schedule(room);
      return;
    }
    const meta = { ...room.data.meta };
    const command = action.decide(() => seededNumber(meta.seed + ':bot:' + meta.gameNumber, meta.botRandomCounter++));
    this.engineCommand(room, id, command, undefined, meta);
  }

  private stopTimers(room: Room): void {
    clearTimeout(room.timer);
    room.bots.stop();
  }
}
