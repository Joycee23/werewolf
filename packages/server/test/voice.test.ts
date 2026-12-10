import { describe, expect, test } from 'vitest';
import { createGame } from '@masoi/engine';
import type { Phase } from '@masoi/engine';
import { defaultSettings, isVoiceServerMessage, isVoiceSignal, MAX_VOICE_SIGNAL_BYTES, roleCounts, validateClientMessage } from '@masoi/shared';
import type { RoleId } from '@masoi/shared';
import type { RoomData, RoomSeat } from '../src/store.js';
import { iceServersFromEnv, voiceChannelFor } from '../src/voice.js';

function room() {
  const seats: RoomSeat[] = Array.from({ length: 8 }, (_, i) => ({
    id: String(i), name: 'Người ' + i, isBot: false, sessionHash: 'session-' + i, disconnectedAt: null,
  }));
  const settings = { ...defaultSettings(), roles: roleCounts({
    WEREWOLF: 1, WOLF_SEER: 1, BIG_BAD_WOLF: 1, WOLF_CUB: 1, CURSED: 1, DOPPELGANGER: 1, SEER: 1, VAMPIRE: 1,
  }) };
  const game = createGame({ gameId: 'game', seats, seed: 'voice-channel-test', settings, now: 10 });
  if (!game.ok) throw new Error(game.message);
  const { state } = game;
  const data: RoomData = {
    code: 'TEST23', state, updatedAt: 10,
    meta: { seats, settings, hostId: '0', hostAssignedAt: 10, gameNumber: 1, seed: 'voice-channel-test', botRandomCounter: 0 },
  };
  const player = (role: RoleId) => state.players.find(({ baseRole }) => baseRole === role)!;
  const voice = (role: RoleId) => voiceChannelFor(data, player(role).id);
  return { data, state, player, voice };
}

describe('voice channel authorization', () => {
  test.each<Phase>(['DAY_DISCUSSION', 'VOTING', 'REVOTE', 'JUDGMENT'])('%s includes all living players only', (phase) => {
    const { state, player, voice } = room();
    state.phase = phase;
    player('CURSED').status = 'DEAD';
    player('WOLF_SEER').status = 'REMOVED';
    expect(voice('VAMPIRE')).toBe('DAY');
    expect(voice('WEREWOLF')).toBe('DAY');
    expect(voice('CURSED')).toBeNull();
    expect(voice('WOLF_SEER')).toBeNull();
  });

  test.each<Phase>(['DAWN', 'NIGHT_DEATH_TRIGGERS', 'DAY_DEATH_TRIGGERS'])('%s has no active channel, including for a Hunter prompt', (phase) => {
    const { state, player, voice } = room();
    state.phase = phase;
    const dead = player('CURSED');
    dead.status = 'DEAD';
    state.resolution = { period: 'NIGHT', deaths: [], prompt: { kind: 'HUNTER_SHOT', playerId: dead.id } };
    expect(voice('CURSED')).toBeNull();
    expect(voice('WEREWOLF')).toBeNull();
  });

  test('opens only during the online wolf call for living current pack members', () => {
    const { state, player, voice } = room();
    expect(voice('WEREWOLF')).toBeNull(); // The first call is for the Doppelganger.
    const calls = state.night!.calls!;
    calls.index = calls.order.indexOf('WEREWOLF');
    for (const role of ['WEREWOLF', 'WOLF_SEER', 'BIG_BAD_WOLF', 'WOLF_CUB'] as const) expect(voice(role)).toBe('WOLF');
    for (const role of ['CURSED', 'DOPPELGANGER', 'SEER', 'VAMPIRE'] as const) expect(voice(role)).toBeNull();

    const cursed = player('CURSED');
    cursed.currentFaction = 'WEREWOLF';
    cursed.packStartsRound = state.round + 1;
    expect(voice('CURSED')).toBeNull();
    state.round++;
    expect(voice('CURSED')).toBe('WOLF');
    const copied = player('DOPPELGANGER');
    copied.effectiveRole = 'WEREWOLF';
    copied.currentFaction = 'WEREWOLF';
    expect(voice('DOPPELGANGER')).toBe('WOLF');
    copied.team = 'LOVERS';
    player('WEREWOLF').status = 'DEAD';
    player('WOLF_SEER').status = 'REMOVED';
    expect(voice('DOPPELGANGER')).toBeNull();
    expect(voice('WEREWOLF')).toBeNull();
    expect(voice('WOLF_SEER')).toBeNull();
    state.settings.playMode = 'IN_PERSON';
    expect(voice('BIG_BAD_WOLF')).toBeNull();
  });

  test('lobby and end include every connected human seat unless room voice is disabled', () => {
    const { data, state, player, voice } = room();
    player('CURSED').status = 'DEAD';
    player('WOLF_SEER').status = 'REMOVED';
    state.phase = 'GAME_END';
    data.meta.seats.find(({ id }) => id === player('VAMPIRE').id)!.disconnectedAt = 10;
    data.meta.seats.find(({ id }) => id === player('SEER').id)!.isBot = true;
    expect(voice('CURSED')).toBe('END');
    expect(voice('WOLF_SEER')).toBe('END');
    expect(voice('VAMPIRE')).toBeNull();
    expect(voice('SEER')).toBeNull();
    state.settings.voiceEnabled = false;
    expect(voice('CURSED')).toBeNull();
    data.state = null;
    expect(voice('CURSED')).toBe('LOBBY');
    expect(voice('VAMPIRE')).toBeNull();
    expect(voice('SEER')).toBeNull();
    expect(voiceChannelFor(data, 'unknown')).toBeNull();
    data.meta.settings.voiceEnabled = false;
    expect(voice('CURSED')).toBeNull();
  });
});

describe('voice protocol', () => {
  test('validates signals and state, including the UTF-8 size boundary', () => {
    const envelope = { description: { type: 'offer', sdp: '' } };
    const length = MAX_VOICE_SIGNAL_BYTES - JSON.stringify(envelope).length;
    envelope.description.sdp = 'a'.repeat(length);
    expect(isVoiceSignal(envelope)).toBe(true);
    envelope.description.sdp += 'a';
    expect(isVoiceSignal(envelope)).toBe(false);
    envelope.description.sdp = 'ế'.repeat(Math.ceil(length / 2));
    expect(isVoiceSignal(envelope)).toBe(false);
    expect(validateClientMessage({ type: 'VOICE_SIGNAL', to: 'p', data: { description: { type: 'rollback', sdp: 'x' } } }).kind).toBe('INVALID');
    expect(validateClientMessage({ type: 'VOICE_SIGNAL', to: 'p', data: { candidate: { candidate: 'x', sdpMLineIndex: -1 } } }).kind).toBe('INVALID');
    expect(validateClientMessage({ type: 'VOICE_SIGNAL', to: 'p', data: { candidate: { candidate: 'x', sdpMid: '0' } } }).kind).toBe('VALID');
    expect(validateClientMessage({ type: 'VOICE_STATE', speaking: true, muted: false }).kind).toBe('VALID');
    expect(validateClientMessage({ type: 'VOICE_STATE', speaking: 0, muted: false }).kind).toBe('INVALID');
    expect(isVoiceServerMessage({ type: 'VOICE_CHANNEL', channel: null, peers: ['p'], iceServers: [] })).toBe(false);
    expect(isVoiceServerMessage({ type: 'VOICE_PEER_STATE', playerId: 'p', speaking: true, muted: false })).toBe(true);
  });

  test('parses default STUN, custom TURN and rejects invalid ICE configuration', () => {
    expect(iceServersFromEnv(undefined)).toEqual([{ urls: 'stun:stun.l.google.com:19302' }]);
    const custom = [{ urls: ['turn:relay.example:3478'], username: 'room', credential: 'secret' }];
    expect(iceServersFromEnv(JSON.stringify(custom))).toEqual(custom);
    expect(iceServersFromEnv('[]')).toEqual([]);
    expect(() => iceServersFromEnv('{')).toThrow('ICE_SERVERS');
    expect(() => iceServersFromEnv('[{"urls":"https://example.com"}]')).toThrow('ICE_SERVERS');
  });
});
