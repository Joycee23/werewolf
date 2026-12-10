import { describe, expect, it } from 'vitest';
import { defaultSettings } from '@masoi/shared';
import type { LivingView, LobbyView, PlayerView } from '@masoi/shared';
import { balanceLabel, countdown, screenFor, websocketAddress } from '../src/model.js';

const lobby: LobbyView = { code: 'ABC234', hostId: 'a', seats: [], settings: defaultSettings() };
const living: LivingView = {
  kind: 'PLAYER', gameId: 'g', round: 1, phase: 'NIGHT', deadline: null,
  self: { id: 'a', role: 'SEER', faction: 'VILLAGE' },
  seats: [{ id: 'b', seat: 1, name: 'Bình', status: 'DEAD' }, { id: 'a', seat: 0, name: 'Ánh', status: 'ALIVE' }],
  reports: [], votes: [], privateResults: [], currentTask: { kind: 'WAITING', message: 'Đang tổng hợp kết quả.' },
};

describe('server view mapping', () => {
  it('chooses home and lobby from available messages', () => {
    expect(screenFor(undefined, undefined)).toEqual({ kind: 'HOME' });
    expect(screenFor(lobby, undefined)).toEqual({ kind: 'LOBBY', view: lobby });
  });

  it('uses public seat order and retains server-provided player data', () => {
    expect(screenFor(undefined, living)).toEqual({
      kind: 'TABLE', view: living, seats: [living.seats[1], living.seats[0]], night: true,
    });
    expect(living.seats.map(({ id }) => id)).toEqual(['b', 'a']);
  });

  it('keeps a dead view isolated even with a previous lobby snapshot', () => {
    expect(screenFor(lobby, { kind: 'DEAD_SCREEN' })).toEqual({ kind: 'DEAD', shot: undefined });
    const shot = { targets: ['a'], deadline: null, targetNames: { a: 'Ánh' } };
    expect(screenFor(lobby, { kind: 'DEAD_SCREEN', shot })).toEqual({ kind: 'DEAD', shot });
  });

  it('presents only the game-end fields the server provided', () => {
    const view: PlayerView = { kind: 'GAME_END', gameId: 'g', round: 1, checkpoint: 'B', roles: [], winners: [] };
    expect(screenFor(lobby, view)).toEqual({ kind: 'END', view });
  });
});

describe('display helpers', () => {
  it('rounds partial countdown seconds up and clamps expired timers', () => {
    expect(countdown(61_000, 1)).toBe('01:01');
    expect(countdown(61_000, 60_999)).toBe('00:01');
    expect(countdown(61_000, 62_000)).toBe('00:00');
    expect(countdown(6_000_000, 0)).toBe('100:00');
  });

  it('labels each direction of the lobby balance score', () => {
    expect([balanceLabel(0), balanceLabel(4), balanceLabel(-2)]).toEqual(['Cân bằng', 'Lệch Dân', 'Lệch Sói']);
  });

  it('normalizes secure URLs, respects explicit paths and rejects other protocols', () => {
    expect(websocketAddress('https://example.com/game')).toBe('wss://example.com/game');
    expect(websocketAddress('localhost:8787')).toBe('ws://localhost:8787/');
    expect(websocketAddress('http://localhost:5173/socket')).toBe('ws://localhost:5173/socket');
    expect(websocketAddress('file:///tmp/index.html')).toBeNull();
    expect(websocketAddress('wss://example.com/#room')).toBeNull();
  });
});
