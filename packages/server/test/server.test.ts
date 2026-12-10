import { EventEmitter, once } from 'node:events';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { join, resolve } from 'node:path';
import Database from 'better-sqlite3';
import { WebSocket } from 'ws';
import { afterEach, describe, expect, test } from 'vitest';
import { defaultSettings, roleCounts, ROOM_CODE_ALPHABET } from '@masoi/shared';
import type { ClientMessage, LivingView, PlayMode, PlayerCommand, PlayerView, ServerMessage } from '@masoi/shared';
import { startServer } from '../src/index.js';
import type { RunningServer, ServerOptions } from '../src/index.js';

type Message<T extends ServerMessage['type']> = Extract<ServerMessage, { type: T }>;

class Client {
  private readonly events = new EventEmitter();
  readonly messages: ServerMessage[] = [];
  session!: Message<'SESSION'>;

  constructor(readonly socket: WebSocket) {
    socket.on('message', (data) => {
      const message = JSON.parse(data.toString()) as ServerMessage;
      this.messages.push(message);
      if (message.type === 'SESSION') this.session = message;
      this.events.emit('message', message);
    });
  }

  send(message: ClientMessage): void {
    this.socket.send(JSON.stringify(message));
  }

  command(command: PlayerCommand): void {
    this.send({ type: 'COMMAND', command });
  }

  async next<T extends ServerMessage['type']>(
    type: T, match: (message: Message<T>) => boolean = () => true, after = 0,
  ): Promise<Message<T>> {
    const matches = (message: ServerMessage): message is Message<T> => message.type === type && match(message as Message<T>);
    const found = this.messages.slice(after).find(matches);
    if (found) return found;
    return new Promise((done, fail) => {
      const timer = setTimeout(() => {
        this.events.off('message', listener);
        fail(new Error('Timed out waiting for ' + type + '. Recent messages: '
          + JSON.stringify(this.messages.slice(-4))));
      }, 2500);
      const listener = (message: ServerMessage) => {
        if (!matches(message)) return;
        clearTimeout(timer);
        this.events.off('message', listener);
        done(message);
      };
      this.events.on('message', listener);
    });
  }

  ownView(predicate: (view: PlayerView) => boolean = () => true, after = 0): Promise<Message<'VIEW'>> {
    return this.next('VIEW', ({ view, audience }) => !audience && predicate(view), after);
  }

  watchViews(onView: (view: PlayerView) => void): void {
    this.events.on('message', (message: ServerMessage) => {
      if (message.type === 'VIEW' && !message.audience) onView(message.view);
    });
  }
}

const servers: RunningServer[] = [];
const sockets: WebSocket[] = [];
const directories: string[] = [];
const onError = (error: unknown) => { throw error; };

afterEach(async () => {
  for (const socket of sockets.splice(0)) socket.terminate();
  for (const server of servers.splice(0)) await server.close();
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true });
});

function fixtureDir(): string {
  const parent = resolve('.data');
  mkdirSync(parent, { recursive: true });
  const directory = mkdtempSync(join(parent, 'server-test-'));
  directories.push(directory);
  return directory;
}

async function server(options: ServerOptions = {}): Promise<RunningServer> {
  const running = await startServer({
    databasePath: ':memory:', host: '127.0.0.1', port: 0, seed: () => 'm3-integration', onError, ...options,
  });
  servers.push(running);
  return running;
}

async function connect(running: RunningServer, message?: ClientMessage): Promise<Client> {
  const socket = new WebSocket('ws://127.0.0.1:' + running.port);
  sockets.push(socket);
  const client = new Client(socket);
  await once(socket, 'open');
  if (message) {
    client.send(message);
    await client.next('SESSION');
  }
  return client;
}

async function create(running: RunningServer, playMode: PlayMode = 'IN_PERSON'): Promise<Client> {
  const host = await connect(running, { type: 'CREATE_ROOM', name: '  Chủ phòng  ' });
  const lobby = await host.next('LOBBY');
  if (lobby.view.settings.playMode !== playMode) {
    host.send({ type: 'UPDATE_SETTINGS', settings: { ...lobby.view.settings, playMode } });
    await host.next('LOBBY', ({ view }) => view.settings.playMode === playMode);
  }
  return host;
}

function joinRoom(running: RunningServer, host: Client, number: number): Promise<Client> {
  return connect(running, { type: 'JOIN_ROOM', code: host.session.code.toLowerCase(), name: 'Người chơi ' + number });
}

async function addBot(host: Client, size: number): Promise<Message<'LOBBY'>> {
  const after = host.messages.length;
  host.send({ type: 'ADD_BOT' });
  return host.next('LOBBY', ({ view }) => view.seats.length === size, after);
}

function night(view: PlayerView): view is LivingView & { currentTask: Extract<LivingView['currentTask'], { kind: 'NIGHT' }> } {
  return view.kind === 'PLAYER' && view.currentTask.kind === 'NIGHT';
}

function answerNoise(client: Client, view: PlayerView): void {
  if (!night(view) || !view.currentTask.noise) throw new Error('Expected a Noise task.');
  const { left, operator, right } = view.currentTask.noise;
  client.command({ type: 'ANSWER_NOISE', answer: operator === '+' ? left + right : left - right });
}

function wolfTarget(view: PlayerView) {
  return night(view) ? view.currentTask.steps.find((step) => step.kind === 'WOLF_TARGET') : undefined;
}

const voiceOffer = { description: { type: 'offer', sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n' } } as const;

describe('Ma Sói server', () => {
  test('publishes changed lobby voice rosters and refreshes a replaced connection', async () => {
    const running = await server();
    const host = await create(running);
    expect(await host.next('VOICE_CHANNEL')).toMatchObject({ channel: 'LOBBY', peers: [] });
    const guest = await joinRoom(running, host, 2);
    const hostId = host.session.playerId;
    const guestId = guest.session.playerId;
    expect(await host.next('VOICE_CHANNEL', ({ peers }) => peers.includes(guestId))).toMatchObject({ channel: 'LOBBY', peers: [guestId] });
    expect(await guest.next('VOICE_CHANNEL')).toMatchObject({ channel: 'LOBBY', peers: [hostId] });
    const beforeBot = host.messages.length;
    await addBot(host, 3);
    expect(host.messages.slice(beforeBot).some(({ type }) => type === 'VOICE_CHANNEL')).toBe(false);

    const bigSignal = { description: { type: 'offer', sdp: 'a'.repeat(32 * 1024) } } as const;
    guest.send({ type: 'VOICE_SIGNAL', to: hostId, data: bigSignal });
    expect(await host.next('VOICE_SIGNAL')).toEqual({ type: 'VOICE_SIGNAL', from: guestId, data: bigSignal });

    const mark = host.messages.length;
    const replacement = await connect(running, { type: 'RECONNECT', sessionToken: guest.session.sessionToken });
    expect(await replacement.next('VOICE_CHANNEL')).toMatchObject({ channel: 'LOBBY', peers: [hostId] });
    await host.next('VOICE_CHANNEL', ({ peers }) => peers.includes(guestId), mark);
    expect(host.messages.slice(mark).filter(({ type }) => type === 'VOICE_CHANNEL')).toMatchObject([
      { channel: 'LOBBY', peers: [] }, { channel: 'LOBBY', peers: [guestId] },
    ]);

    host.send({ type: 'UPDATE_SETTINGS', settings: { ...defaultSettings(), voiceEnabled: false } });
    for (const client of [host, replacement]) {
      expect(await client.next('VOICE_CHANNEL', ({ channel }) => channel === null)).toEqual({
        type: 'VOICE_CHANNEL', channel: null, peers: [], iceServers: [],
      });
    }
  });
  test('serves health, static files and the SPA fallback over HTTP', async () => {
    const fixture = fixtureDir();
    const clientDist = join(fixture, 'dist');
    mkdirSync(clientDist);
    writeFileSync(join(clientDist, 'index.html'), '<!doctype html><title>Ma Sói</title>');
    writeFileSync(join(clientDist, 'app.js'), 'console.log("Ma Sói")');
    if (process.platform !== 'win32') {
      writeFileSync(join(fixture, 'outside.txt'), 'Bên ngoài thư mục web');
      symlinkSync(join(fixture, 'outside.txt'), join(clientDist, 'outside.txt'), 'file');
    }
    const running = await server({ clientDist });
    const base = 'http://127.0.0.1:' + running.port;
    expect(await (await fetch(base + '/health')).json()).toEqual({ ok: true });
    const asset = await fetch(base + '/app.js');
    expect(asset.headers.get('content-type')).toContain('text/javascript');
    expect(await asset.text()).toContain('console.log');
    expect(await (await fetch(base + '/phong/ABCD23')).text()).toContain('<title>Ma Sói</title>');
    if (process.platform !== 'win32') expect((await fetch(base + '/outside.txt')).status).toBe(404);
    expect(await (await fetch(base + '/health', { method: 'POST' })).status).toBe(405);
    const head = await fetch(base + '/app.js', { method: 'HEAD' });
    expect(head.status).toBe(200);
    expect(await head.text()).toBe('');
    const missing = await server({ clientDist: join(clientDist, 'missing') });
    expect((await fetch('http://127.0.0.1:' + missing.port + '/')).status).toBe(404);
  });

  test('manages the lobby, authenticates host actions and locks seats after start', async () => {
    const running = await server({ botDelayMs: 20_000 });
    const host = await create(running);
    expect(host.session.code).toHaveLength(6);
    expect([...host.session.code].every((char) => ROOM_CODE_ALPHABET.includes(char))).toBe(true);
    expect(host.session.sessionToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const guest = await joinRoom(running, host, 2);
    let lobby = await host.next('LOBBY', ({ view }) => view.seats.length === 2);
    expect(lobby.view.seats.map(({ id, seat, name }) => [id, seat, name])).toEqual([
      [host.session.playerId, 0, 'Chủ phòng'], [guest.session.playerId, 1, 'Người chơi 2'],
    ]);
    guest.send({ type: 'ADD_BOT' });
    expect((await guest.next('REJECTED')).error).toBe('FORBIDDEN');
    host.send({ type: 'START_GAME' });
    expect((await host.next('REJECTED')).error).toBe('INVALID_SETUP');

    host.send({ type: 'UPDATE_SETTINGS', settings: { ...defaultSettings(), discussionSeconds: 0 } });
    expect((await host.next('REJECTED', ({ message }) => message.includes('thảo luận'))).error).toBe('INVALID_SETUP');
    const third = await joinRoom(running, host, 3);
    await host.next('LOBBY', ({ view }) => view.seats.length === 3);
    const kickedToken = third.session.sessionToken;
    host.send({ type: 'KICK_PLAYER', playerId: third.session.playerId });
    expect((await third.next('ROOM_LEFT')).reason).toBe('KICKED');
    third.send({ type: 'RECONNECT', sessionToken: kickedToken });
    expect((await third.next('REJECTED')).error).toBe('SESSION_INVALID');

    await addBot(host, 3);
    lobby = await addBot(host, 4);
    const removedBot = lobby.view.seats[2]!.id;
    const before = host.messages.length;
    host.send({ type: 'REMOVE_BOT', playerId: removedBot });
    await host.next('LOBBY', ({ view }) => view.seats.length === 3, before);
    lobby = await addBot(host, 4);
    const reordered = lobby.view.seats.map(({ id }) => id).reverse();
    host.send({ type: 'REORDER_SEATS', playerIds: reordered });
    await host.next('LOBBY', ({ view }) => view.seats[0]?.id === reordered[0]);
    host.send({ type: 'SET_ROLES', roles: { WEREWOLF: 1, VILLAGER: 3 } });
    await host.next('LOBBY', ({ view }) => view.settings.roles.VILLAGER === 3);
    const beforePreset = host.messages.length;
    host.send({ type: 'APPLY_PRESET', playerCount: 4 });
    await host.next('LOBBY', ({ view }) => view.settings.roles.SEER === 1, beforePreset);
    host.send({ type: 'START_GAME' });
    const view = (await guest.ownView(night)).view;
    expect(night(view) && view.seats.map(({ id }) => id)).toEqual(reordered);
    expect((await host.next('VIEW', ({ audience }) => audience === 'HOST')).view.kind).toBe('HOST');

    third.send({ type: 'JOIN_ROOM', code: host.session.code, name: 'Người đến muộn' });
    expect((await third.next('REJECTED', ({ error }) => error === 'INVALID_PHASE')).error).toBe('INVALID_PHASE');
    host.send({ type: 'REORDER_SEATS', playerIds: [...reordered].reverse() });
    expect((await host.next('REJECTED', ({ error }) => error === 'INVALID_PHASE')).error).toBe('INVALID_PHASE');
    expect(guest.messages.filter(({ type }) => type === 'REJECTED')).toHaveLength(1);
  });

  test('restores a lobby seat, gives a reconnect the socket exclusively, and transfers a disconnected host', async () => {
    const running = await server({ hostGraceMs: 120 });
    const host = await create(running);
    await addBot(host, 2);
    const next = await joinRoom(running, host, 3);
    const last = await joinRoom(running, host, 4);
    const replacement = connect(running, { type: 'RECONNECT', sessionToken: host.session.sessionToken });
    const oldClose = once(host.socket, 'close');
    const restored = await replacement;
    await oldClose;
    expect(restored.session).toEqual(host.session);
    const lobby = await restored.next('LOBBY');
    expect(lobby.view.hostId).toBe(host.session.playerId);
    expect(lobby.view.seats[0]?.id).toBe(host.session.playerId);

    restored.socket.close();
    await next.next('LOBBY', ({ view }) => view.seats[0]?.connected === false && view.hostId === host.session.playerId);
    await next.next('LOBBY', ({ view }) => view.hostId === next.session.playerId);
    const again = await connect(running, { type: 'RECONNECT', sessionToken: host.session.sessionToken });
    expect((await again.next('LOBBY')).view.hostId).toBe(next.session.playerId);
    next.send({ type: 'LEAVE_ROOM' });
    expect((await next.next('ROOM_LEFT')).reason).toBe('LEFT');
    await last.next('LOBBY', ({ view }) => view.hostId === last.session.playerId && view.seats.length === 3);
  });

  test('hands an active game to the next living human and preserves vacated seats', async () => {
    const running = await server({ botDelayMs: 20_000 });
    const host = await create(running);
    const removed = await joinRoom(running, host, 2);
    await addBot(host, 3);
    const successor = await joinRoom(running, host, 4);
    host.send({ type: 'SET_ROLES', roles: { WEREWOLF: 1, VILLAGER: 3 } });
    host.send({ type: 'START_GAME' });
    await removed.ownView(night);
    host.send({ type: 'COMMAND', command: { type: 'REMOVE_PLAYER', playerId: removed.session.playerId } });
    await removed.ownView((view) => view.kind === 'DEAD_SCREEN');
    host.send({ type: 'LEAVE_ROOM' });
    await host.next('ROOM_LEFT');
    const { view } = await successor.next('VIEW', ({ audience }) => audience === 'HOST');
    expect(view).toMatchObject({
      kind: 'HOST',
      seats: [
        { id: host.session.playerId, seat: 0, status: 'REMOVED' },
        { id: removed.session.playerId, seat: 1, status: 'REMOVED' },
        { seat: 2, status: 'ALIVE' },
        { id: successor.session.playerId, seat: 3, status: 'ALIVE' },
      ],
    });
    expect(removed.messages.some((message) => message.type === 'VIEW' && message.audience === 'HOST')).toBe(false);
    host.send({ type: 'RECONNECT', sessionToken: host.session.sessionToken });
    expect((await host.next('REJECTED')).error).toBe('SESSION_INVALID');
  });

  test('caps the combined human and bot lobby at 30 seats', async () => {
    const running = await server();
    const host = await create(running);
    for (let size = 2; size <= 30; size++) await addBot(host, size);
    host.send({ type: 'ADD_BOT' });
    expect((await host.next('REJECTED')).error).toBe('ROOM_FULL');
    const late = await connect(running);
    late.send({ type: 'JOIN_ROOM', code: host.session.code, name: 'Người chơi mới' });
    expect((await late.next('REJECTED')).error).toBe('ROOM_FULL');
  });

  test('ignores unknown types, validates nested commands, and limits messages and chat', async () => {
    const running = await server();
    const host = await create(running);
    const guest = await joinRoom(running, host, 2);
    host.socket.send(JSON.stringify({ type: 'UNRECOGNIZED', payload: 'bỏ qua' }));
    host.socket.send(JSON.stringify({ type: 'COMMAND', command: { type: 'UNRECOGNIZED' } }));
    host.socket.send(JSON.stringify({ type: 'COMMAND', command: { type: 'USE_ABILITY', stepId: 'POTIONS', input: { heal: null } } }));
    expect((await host.next('REJECTED')).error).toBe('INVALID_COMMAND');
    host.socket.send(JSON.stringify({ type: 'COMMAND', command: { type: 'SET_CONNECTED', playerId: guest.session.playerId, connected: false } }));
    await host.next('REJECTED', ({ error }) => error === 'FORBIDDEN');
    const impersonation = host.messages.length;
    host.socket.send(JSON.stringify({ type: 'COMMAND', command: { type: 'START_VOTING', actorId: 'HOST' } }));
    await host.next('REJECTED', ({ error }) => error === 'INVALID_COMMAND', impersonation);
    const tooLong = host.messages.length;
    host.send({ type: 'CHAT', text: 'ố'.repeat(301) });
    await host.next('REJECTED', ({ message }) => message.includes('300'), tooLong);
    for (let index = 0; index < 5; index++) host.send({ type: 'CHAT', text: '  Xin chào ' + index + '  ' });
    await guest.next('CHAT', ({ text }) => text === 'Xin chào 3');
    expect((await guest.next('CHAT')).channel).toBe('LOBBY');
    await host.next('REJECTED', ({ error }) => error === 'RATE_LIMITED');
    expect(host.messages.filter(({ type }) => type === 'REJECTED')).toHaveLength(5);
    expect(guest.messages.filter(({ type }) => type === 'REJECTED')).toHaveLength(0);

    const noisy = await connect(running);
    const policyClose = once(noisy.socket, 'close');
    for (let index = 0; index < 150; index++) noisy.socket.send('{"type":"UNRECOGNIZED"}');
    expect((await policyClose)[0]).toBe(1008);
    const oversized = await connect(running);
    const payloadClose = once(oversized.socket, 'close');
    oversized.socket.send('x'.repeat(16 * 1024 + 1));
    expect((await payloadClose)[0]).toBe(1009);
  });

  test('isolates wolf chat, hides private role data and excludes dead and removed players from day chat', async () => {
    const running = await server();
    const host = await create(running);
    const clients = [host];
    for (let index = 2; index <= 6; index++) clients.push(await joinRoom(running, host, index));
    host.send({ type: 'UPDATE_SETTINGS', settings: { ...defaultSettings(), playMode: 'IN_PERSON', deathReveal: 'NO_REVEAL' } });
    host.send({ type: 'SET_ROLES', roles: { WEREWOLF: 2, VILLAGER: 4 } });
    host.send({ type: 'START_GAME' });
    const entries = await Promise.all(clients.map(async (client) => ({ client, view: (await client.ownView(night)).view })));
    const wolves = entries.filter(({ view }) => wolfTarget(view));
    const villagers = entries.filter(({ view }) => night(view) && view.self.role === 'VILLAGER');
    const [wolf1, wolf2] = wolves.map(({ client }) => client);
    const [victim, removed, living] = villagers.filter(({ client }) => client !== host).map(({ client }) => client);
    expect(wolves).toHaveLength(2);
    expect(villagers).toHaveLength(4);
    const privateView = (await victim!.ownView()).view;
    expect(night(privateView) && privateView.wolfTeammates).toBeUndefined();
    expect(night(privateView) && privateView.seats.every((seat) => Object.keys(seat).sort().join() === 'id,name,seat,status')).toBe(true);
    expect(JSON.stringify(privateView)).not.toMatch(/WEREWOLF|baseRole|effectiveRole|rng|roleState|sessionToken/);
    const dashboard = (await host.next('VIEW', ({ audience }) => audience === 'HOST')).view;
    expect(JSON.stringify(dashboard)).not.toMatch(/baseRole|effectiveRole|currentFaction|sessionToken/);

    wolf2!.send({ type: 'CHAT', text: 'Tin riêng của bầy Sói' });
    await wolf1!.next('CHAT', ({ channel }) => channel === 'WOLF_PACK');
    await wolf2!.next('CHAT', ({ channel }) => channel === 'WOLF_PACK');
    living!.send({ type: 'CHAT', text: 'Dân làng thử trò chuyện' });
    await living!.next('REJECTED', ({ error }) => error === 'FORBIDDEN');

    const targetId = victim!.session.playerId;
    wolf2!.command({ type: 'WOLF_PICK', targetId });
    await wolf1!.ownView((view) => wolfTarget(view)?.firstPick?.targetId === targetId);
    wolf1!.command({ type: 'WOLF_PICK', targetId });
    wolf1!.command({ type: 'WOLF_CONFIRM' });
    wolf2!.command({ type: 'WOLF_CONFIRM' });
    for (const { client, view } of entries) answerNoise(client, view);

    expect((await victim!.ownView((view) => view.kind === 'DEAD_SCREEN')).view).toEqual({ kind: 'DEAD_SCREEN' });
    await living!.ownView((view) => view.kind === 'PLAYER' && view.phase === 'DAY_DISCUSSION');
    host.send({ type: 'COMMAND', command: { type: 'REMOVE_PLAYER', playerId: removed!.session.playerId } });
    expect((await removed!.ownView((view) => view.kind === 'DEAD_SCREEN')).view).toEqual({ kind: 'DEAD_SCREEN' });
    living!.send({ type: 'CHAT', text: 'Đã sang ban ngày' });
    await wolf1!.next('CHAT', ({ channel }) => channel === 'DAY');
    victim!.send({ type: 'CHAT', text: 'Tin nhắn khi đã chết' });
    await victim!.next('REJECTED', ({ error }) => error === 'NOT_ALIVE');
    expect(victim!.messages.filter(({ type }) => type === 'CHAT')).toEqual([]);
    expect(removed!.messages.filter(({ type }) => type === 'CHAT')).toEqual([]);
    expect(living!.messages.filter(({ type }) => type === 'CHAT')).toEqual([
      expect.objectContaining({ channel: 'DAY', text: 'Đã sang ban ngày' }),
    ]);
    host.send({ type: 'COMMAND', command: { type: 'START_VOTING' } });
    await living!.ownView((view) => view.kind === 'PLAYER' && view.phase === 'VOTING');
  });

  test('allows lobby chat with in-game chat disabled, and restores a live game seat and its current view', async () => {
    const running = await server({ botDelayMs: 20_000 });
    const host = await create(running);
    const guest = await joinRoom(running, host, 2);
    await addBot(host, 3);
    await addBot(host, 4);
    host.send({ type: 'UPDATE_SETTINGS', settings: { ...defaultSettings(), playMode: 'IN_PERSON', chatEnabled: false } });
    host.send({ type: 'CHAT', text: 'Hẹn gặp trong trận' });
    await guest.next('CHAT', ({ channel }) => channel === 'LOBBY');
    host.send({ type: 'START_GAME' });
    const nightView = (await guest.ownView(night)).view;
    answerNoise(guest, nightView);
    const completed = (await guest.ownView((view) => night(view) && view.currentTask.noise?.completed === true)).view;
    guest.send({ type: 'CHAT', text: 'Kênh đã tắt' });
    expect((await guest.next('REJECTED')).error).toBe('FORBIDDEN');

    const guestId = guest.session.playerId;
    guest.socket.close();
    const disconnected = (await host.ownView((view) => view.kind === 'PLAYER'
      && view.seats.some((seat) => seat.id === guestId && seat.connected === false))).view;
    expect(disconnected).toMatchObject({ kind: 'PLAYER', chatEnabled: false });
    await host.next('VIEW', ({ view }) => view.kind === 'HOST' && view.disconnectedPlayerIds.includes(guestId));
    const after = host.messages.length;
    const guestAgain = await connect(running, { type: 'RECONNECT', sessionToken: guest.session.sessionToken });
    expect(guestAgain.session.playerId).toBe(guestId);
    expect((await guestAgain.ownView()).view).toEqual(completed);
    await host.next('VIEW', ({ view }) => view.kind === 'HOST' && !view.disconnectedPlayerIds.includes(guestId), after);
  });

  test('persists hashed sessions and events in WAL, then restores the exact seat and overdue timers after restart', async () => {
    const databasePath = join(fixtureDir(), 'masoi.db');
    const running = await server({ databasePath });
    const host = await create(running);
    const guest = await joinRoom(running, host, 2);
    await joinRoom(running, host, 3);
    await joinRoom(running, host, 4);
    host.send({ type: 'UPDATE_SETTINGS', settings: { ...defaultSettings(), playMode: 'IN_PERSON',
      nightTimeoutSeconds: 0.4, discussionSeconds: 0.4 } });
    host.send({ type: 'START_GAME' });
    const initial = (await guest.ownView(night)).view;
    expect(night(initial)).toBe(true);
    if (!night(initial)) throw new Error('Expected a night view.');
    await running.close();

    const inspection = new Database(databasePath);
    expect(inspection.pragma('journal_mode', { simple: true })).toBe('wal');
    const row = inspection.prepare('SELECT meta_json FROM rooms WHERE code = ?').get(host.session.code) as { meta_json: string };
    expect(row.meta_json).toContain('sessionHash');
    expect(row.meta_json).not.toContain(host.session.sessionToken);
    expect(row.meta_json).not.toContain(guest.session.sessionToken);
    const eventCount = () => (inspection.prepare('SELECT count(*) AS n FROM events').get() as { n: number }).n;
    const countBefore = eventCount();
    inspection.prepare(`UPDATE rooms
      SET meta_json = json_remove(meta_json, '$.settings.playMode', '$.settings.callMinSeconds', '$.settings.callMaxSeconds'),
        state_json = json_remove(state_json, '$.settings.playMode', '$.settings.callMinSeconds', '$.settings.callMaxSeconds')
      WHERE code = ?`).run(host.session.code);
    await delay(Math.max(0, initial.deadline! - Date.now()) + 15);
    const reboot = await server({ databasePath });
    const restored = await connect(reboot, { type: 'RECONNECT', sessionToken: guest.session.sessionToken });
    const view = (await restored.ownView()).view;
    expect(restored.session).toEqual(guest.session);
    expect(view).toMatchObject({ kind: 'PLAYER', gameId: initial.gameId, phase: 'DAY_DISCUSSION', self: initial.self });
    expect(eventCount()).toBeGreaterThan(countBefore);
    await connect(reboot, { type: 'RECONNECT', sessionToken: host.session.sessionToken });
    await restored.ownView((view) => view.kind === 'PLAYER' && view.phase === 'VOTING');
    inspection.close();
  });

  test('expires an idle room on boot while keeping the append-only event log', async () => {
    const databasePath = join(fixtureDir(), 'masoi.db');
    const running = await server({ databasePath });
    const host = await create(running);
    await running.close();
    const db = new Database(databasePath);
    db.prepare('UPDATE rooms SET updated_at = ?').run(Date.now() - 25 * 60 * 60 * 1000);
    const reboot = await server({ databasePath });
    const guest = await connect(reboot);
    guest.send({ type: 'RECONNECT', sessionToken: host.session.sessionToken });
    expect((await guest.next('REJECTED')).error).toBe('SESSION_INVALID');
    expect(db.prepare('SELECT code FROM rooms').all()).toEqual([]);
    expect(db.prepare('SELECT id FROM events').all().length).toBeGreaterThan(0);
    db.close();
  });

  test('finishes a five-player game through normal actions with four bots and one scripted client, then restarts it', async () => {
    const running = await server({ botDelayMs: 0 });
    const host = await create(running);
    for (let size = 2; size <= 5; size++) await addBot(host, size);
    host.send({ type: 'SET_ROLES', roles: { WEREWOLF: 1, VILLAGER: 4 } });
    const played = new Set<string>();
    host.watchViews((view) => {
      if (view.kind !== 'PLAYER') return;
      const { currentTask: task } = view;
      let command: PlayerCommand | undefined;
      if (task.kind === 'NIGHT') {
        const { noise } = task;
        const step = task.steps.find((item) => item.kind === 'WOLF_TARGET');
        if (noise && !noise.completed) {
          const answer = noise.operator === '+' ? noise.left + noise.right : noise.left - noise.right;
          command = { type: 'ANSWER_NOISE', answer };
        } else if (step?.kind === 'WOLF_TARGET' && !step.confirmed) {
          command = step.selected === null ? { type: 'WOLF_PICK', targetId: step.targets[0]! } : { type: 'WOLF_CONFIRM' };
        }
      } else if (task.kind === 'DISCUSSION' && task.canReady && !task.ready) {
        command = { type: 'READY_TO_VOTE' };
      } else if (task.kind === 'VOTE' && !task.ballot.locked) {
        command = task.ballot.selection === undefined
          ? { type: 'SELECT_VOTE', targetId: task.candidates.find((id) => id !== view.self.id) ?? task.candidates[0]! }
          : { type: 'LOCK_VOTE' };
      }
      if (!command) return;
      const key = [view.gameId, view.round, view.phase, command.type].join(':');
      if (played.has(key)) return;
      played.add(key);
      host.command(command);
    });
    host.send({ type: 'START_GAME' });
    const { view: finished, roomHost } = await host.ownView((view) => view.kind === 'GAME_END');
    if (finished.kind !== 'GAME_END') throw new Error('Expected game end.');
    expect(roomHost).toBe(true);
    expect(finished.roles).toHaveLength(5);
    expect([...played].some((key) => key.endsWith(':ANSWER_NOISE'))).toBe(true);
    expect(host.messages.some((message) => message.type === 'VIEW' && message.audience === 'HOST'
      && message.view.kind === 'GAME_END')).toBe(false);
    expect(host.messages.filter(({ type }) => type === 'REJECTED')).toEqual([]);
    host.send({ type: 'RESTART_GAME' });
    const restarted = (await host.ownView((view) => night(view) && view.gameId !== finished.gameId)).view;
    expect(restarted).toMatchObject({ round: 1, seats: expect.arrayContaining([{ id: host.session.playerId, seat: 0, name: 'Chủ phòng', status: 'ALIVE' }]) });
  });

  test.each([false, true])('paces discussion with five bots (human readies early: %s)', async (readyEarly) => {
    const running = await server({ botDelayMs: 0, seed: () => 'discussion-10' });
    const host = await create(running);
    for (let size = 2; size <= 6; size++) await addBot(host, size);
    const discussionSeconds = readyEarly ? 10 : 1.5;
    const settings = defaultSettings();
    host.send({ type: 'UPDATE_SETTINGS', settings: {
      ...settings, playMode: 'IN_PERSON', discussionSeconds, roles: roleCounts({ WEREWOLF: 1, VILLAGER: 5 }),
    } });
    let firstBotReadyAt: number | undefined;
    host.watchViews((view) => {
      if (view.kind === 'PLAYER' && view.currentTask.kind === 'DISCUSSION'
        && (view.currentTask.readyCount ?? 0) > Number(view.currentTask.ready)) firstBotReadyAt ??= Date.now();
    });
    host.send({ type: 'START_GAME' });
    const { view: initial } = await host.ownView(night);
    answerNoise(host, initial);
    const bite = wolfTarget(initial);
    if (bite?.kind !== 'WOLF_TARGET') throw new Error('Expected the host to be the wolf.');
    host.command({ type: 'WOLF_PICK', targetId: bite.targets[0]! });
    host.command({ type: 'WOLF_CONFIRM' });
    const { view } = await host.ownView((entry) => entry.kind === 'PLAYER' && entry.phase === 'DAY_DISCUSSION');
    expect(view).toMatchObject({ currentTask: { ready: false, readyCount: 0 } });
    if (view.kind !== 'PLAYER' || view.deadline === null) throw new Error('Expected a timed discussion.');
    const start = view.deadline - discussionSeconds * 1000;
    if (readyEarly) {
      await delay(80);
      expect(firstBotReadyAt).toBeUndefined();
      host.command({ type: 'READY_TO_VOTE' });
    }
    await host.ownView((entry) => entry.kind === 'PLAYER' && entry.phase === 'VOTING');
    expect(firstBotReadyAt).toBeDefined();
    if (!readyEarly) {
      expect(firstBotReadyAt!).toBeGreaterThanOrEqual(start + discussionSeconds * 550);
      expect(firstBotReadyAt!).toBeLessThan(view.deadline);
    }
  });

  test('a BASIC wolf uses the human pack member’s first target and confirms it before timeout', async () => {
    const running = await server({ botDelayMs: 90 });
    const host = await create(running);
    for (let size = 2; size <= 5; size++) await addBot(host, size);
    host.send({ type: 'SET_ROLES', roles: { WEREWOLF: 2, VILLAGER: 3 } });
    host.send({ type: 'START_GAME' });
    const initial = (await host.ownView(night)).view;
    const step = wolfTarget(initial);
    expect(step).toBeDefined();
    const targetId = step!.targets.at(-1)!;
    host.command({ type: 'WOLF_PICK', targetId });
    host.command({ type: 'WOLF_CONFIRM' });
    answerNoise(host, initial);
    const result = (await host.ownView((view) => view.kind === 'GAME_END')).view;
    expect(result).toMatchObject({
      kind: 'GAME_END', checkpoint: 'A',
      roles: expect.arrayContaining([expect.objectContaining({ id: targetId, status: 'DEAD' })]),
    });
  });

  test('finishes an online game with bots acting inside moderator calls', async () => {
    const databasePath = join(fixtureDir(), 'online.db');
    const running = await server({ databasePath, botDelayMs: [105, 135] });
    const host = await create(running, 'ONLINE');
    expect((await host.next('LOBBY')).view.settings).toMatchObject({
      playMode: 'ONLINE', callMinSeconds: 6, callMaxSeconds: 45,
    });
    const bots = new Set<string>();
    for (let size = 2; size <= 6; size++) {
      const { view } = await addBot(host, size);
      bots.add(view.seats.at(-1)!.id);
    }
    host.send({ type: 'UPDATE_SETTINGS', settings: {
      ...defaultSettings(), roleMode: 'CUSTOM', roles: roleCounts({ WEREWOLF: 2, SEER: 1, VILLAGER: 3 }),
      callMinSeconds: 0.06, callMaxSeconds: 0.38, discussionSeconds: 0.09, votingSeconds: 0.4,
    } });
    const played = new Set<string>();
    host.watchViews((view) => {
      if (!night(view)) return;
      expect(view.currentTask.noise).toBeUndefined();
      const step = wolfTarget(view);
      const seer = view.currentTask.steps.find(({ kind }) => kind === 'SEER');
      const command: PlayerCommand | undefined = step && !step.confirmed
        ? step.selected === null ? { type: 'WOLF_PICK', targetId: step.firstPick?.targetId ?? step.targets[0]! }
          : { type: 'WOLF_CONFIRM' }
        : seer ? { type: 'SKIP_ABILITY', stepId: seer.id } : undefined;
      const key = view.currentCall?.callId + ':' + command?.type;
      if (!command || played.has(key)) return;
      played.add(key);
      host.command(command);
    });
    host.send({ type: 'START_GAME' });
    const first = (await host.ownView()).view;
    expect(first).toMatchObject({ kind: 'PLAYER', currentCall: { role: 'SEER' } });
    expect((await host.ownView((view) => view.kind === 'GAME_END')).view).toMatchObject({
      roles: expect.arrayContaining([expect.objectContaining({ status: 'DEAD' })]),
    });
    expect(host.messages.filter(({ type }) => type === 'REJECTED')).toEqual([]);
    const db = new Database(databasePath, { readonly: true });
    const rows = db.prepare('SELECT event_json FROM events ORDER BY id').all() as { event_json: string }[];
    db.close();
    let call: string | undefined;
    let botConfirmed = false;
    for (const { event_json } of rows) {
      const { entry } = JSON.parse(event_json);
      if (entry?.type === 'NIGHT_CALL_STARTED') call = entry.role;
      if (entry?.type === 'WOLF_CONFIRM' && bots.has(entry.playerId)) {
        expect(call).toBe('WEREWOLF');
        botConfirmed = true;
      }
      expect(entry?.type ?? '').not.toMatch(/^NOISE/);
    }
    expect(botConfirmed).toBe(true);
  });

  test('opens online wolf chat only for the pack and only while the moderator calls it', async () => {
    const running = await server();
    const host = await create(running, 'ONLINE');
    const clients = [host];
    for (let index = 2; index <= 6; index++) clients.push(await joinRoom(running, host, index));
    host.send({ type: 'UPDATE_SETTINGS', settings: {
      ...defaultSettings(), roleMode: 'CUSTOM', roles: roleCounts({ WEREWOLF: 2, SEER: 1, WITCH: 1, VILLAGER: 2 }),
      callMinSeconds: 0.07, callMaxSeconds: 2,
    } });
    host.send({ type: 'START_GAME' });
    const byRole = async (role: LivingView['self']['role']) => {
      const entries = await Promise.all(clients.map(async (client) => ({ client, view: (await client.ownView()).view })));
      return entries.filter(({ view }) => view.kind === 'PLAYER' && view.self.role === role).map(({ client }) => client);
    };
    const [first, second] = await byRole('WEREWOLF');
    const [seer] = await byRole('SEER');
    const [villager] = await byRole('VILLAGER');
    const [witch] = await byRole('WITCH');
    for (const client of clients) expect((await client.next('VOICE_CHANNEL', ({ channel }) => channel === null)).peers).toEqual([]);
    first!.send({ type: 'CHAT', text: 'Chưa tới lượt của Sói' });
    await first!.next('REJECTED', ({ error }) => error === 'FORBIDDEN');
    seer!.command({ type: 'SKIP_ABILITY', stepId: 'INSPECT' });
    await first!.ownView((view) => view.kind === 'PLAYER' && view.currentCall?.role === 'WEREWOLF');
    const firstId = first!.session.playerId;
    const secondId = second!.session.playerId;
    const villagerId = villager!.session.playerId;
    expect((await first!.next('VOICE_CHANNEL', ({ channel }) => channel === 'WOLF')).peers).toEqual([secondId]);
    expect((await second!.next('VOICE_CHANNEL', ({ channel }) => channel === 'WOLF')).peers).toEqual([firstId]);
    first!.send({ type: 'VOICE_SIGNAL', to: villagerId, data: voiceOffer });
    first!.send({ type: 'VOICE_SIGNAL', to: secondId, data: voiceOffer });
    first!.send({ type: 'VOICE_STATE', speaking: true, muted: false });
    villager!.send({ type: 'VOICE_SIGNAL', to: firstId, data: voiceOffer });
    villager!.send({ type: 'VOICE_STATE', speaking: true, muted: false });
    expect(await second!.next('VOICE_SIGNAL')).toEqual({ type: 'VOICE_SIGNAL', from: firstId, data: voiceOffer });
    expect(await second!.next('VOICE_PEER_STATE')).toEqual({ type: 'VOICE_PEER_STATE', playerId: firstId, speaking: true, muted: false });
    first!.send({ type: 'CHAT', text: 'Sói đang chọn mục tiêu' });
    await second!.next('CHAT', ({ channel }) => channel === 'WOLF_PACK');
    expect(villager!.messages.some(({ type }) => type === 'CHAT')).toBe(false);
    const marks = clients.map(({ messages }) => messages.length);
    for (const wolf of [first!, second!]) {
      wolf.command({ type: 'WOLF_PICK', targetId: villagerId });
      wolf.command({ type: 'WOLF_CONFIRM' });
    }
    await first!.ownView((view) => view.kind === 'PLAYER' && view.currentCall?.role === 'WITCH');
    const after = first!.messages.length;
    first!.send({ type: 'CHAT', text: 'Đã hết lượt của Sói' });
    await first!.next('REJECTED', ({ error }) => error === 'FORBIDDEN', after);
    for (const wolf of [first!, second!]) {
      expect((await wolf.next('VOICE_CHANNEL', ({ channel }) => channel === null, marks[clients.indexOf(wolf)])).peers).toEqual([]);
    }
    for (const client of [first!, villager!]) {
      expect(client.messages.filter(({ type }) => type === 'VOICE_SIGNAL' || type === 'VOICE_PEER_STATE')).toEqual([]);
    }
    expect(villager!.messages.some((message) => message.type === 'VOICE_CHANNEL' && message.channel === 'WOLF')).toBe(false);

    const witchView = (await witch!.ownView((view) => view.kind === 'PLAYER' && view.currentCall?.role === 'WITCH')).view;
    if (!night(witchView)) throw new Error('Expected the witch’s turn.');
    witch!.command({ type: 'SKIP_ABILITY', stepId: witchView.currentTask.steps.find(({ kind }) => kind === 'WITCH')!.id });
    await villager!.ownView((view) => view.kind === 'DEAD_SCREEN');
    const day = await first!.next('VOICE_CHANNEL', ({ channel }) => channel === 'DAY');
    expect(day.peers).toHaveLength(4);
    expect(day.peers).not.toContain(villagerId);
    const afterDeath = villager!.messages.length;
    const afterSecond = second!.messages.length;
    first!.send({ type: 'VOICE_SIGNAL', to: villagerId, data: voiceOffer });
    first!.send({ type: 'VOICE_STATE', speaking: true, muted: false });
    await second!.next('VOICE_PEER_STATE', ({ playerId }) => playerId === firstId, afterSecond);
    expect(villager!.messages.slice(afterDeath).filter(({ type }) => type.startsWith('VOICE_'))).toEqual([]);
  });
});
