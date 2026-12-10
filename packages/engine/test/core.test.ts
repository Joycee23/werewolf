import { describe, expect, it } from 'vitest';
import { applyCommand, createGame, pendingDeadline, tick, viewFor } from '@masoi/engine';
import type { GameState } from '@masoi/engine';
import { defaultSettings, presetFor, roleCounts } from '@masoi/shared';
import type { RoleCounts } from '@masoi/shared';
import { Game, seatsFor, unwrap } from './game.js';

const village: RoleCounts = roleCounts({ WEREWOLF: 1, VILLAGER: 4 });
const lobby = (roles: RoleCounts, count = 5) => ({
  gameId: 'trận-1', seed: 'lửa-trại', settings: { ...defaultSettings(), roles, playMode: 'IN_PERSON' as const },
  seats: seatsFor(count), now: 100,
});

describe('setup, atomicity and persistence', () => {
  it('rejects a neutral-only game and a Village-only game', () => {
    expect(createGame(lobby(roleCounts({ TANNER: 1, VAMPIRE: 1, CULT_LEADER: 1, DOPPELGANGER: 1 }), 4)))
      .toMatchObject({ ok: false, error: 'INVALID_SETUP', message: expect.stringContaining('phe Sói') });
    expect(createGame(lobby(roleCounts({ VILLAGER: 5 }))))
      .toMatchObject({ ok: false, error: 'INVALID_SETUP', message: expect.stringContaining('phe Sói') });
  });

  it('validates player minimum, seat IDs, role count, singleton and pair slots', () => {
    expect(createGame(lobby(presetFor(4)!, 3))).toMatchObject({ ok: false, message: expect.stringContaining('bốn') });
    expect(createGame(lobby(presetFor(4)!))).toMatchObject({ ok: false, message: expect.stringContaining('Tổng số vai') });
    expect(createGame(lobby(roleCounts({ WEREWOLF: 1, WITCH: 2, VILLAGER: 2 }))))
      .toMatchObject({ ok: false, message: expect.stringContaining('tối đa một') });
    expect(createGame(lobby(roleCounts({ WEREWOLF: 1, TWINS: 1, VILLAGER: 3 }))))
      .toMatchObject({ ok: false, message: expect.stringContaining('theo cặp') });
    const input = lobby(village);
    input.seats[1]!.id = input.seats[0]!.id;
    expect(createGame(input)).toMatchObject({ ok: false, error: 'INVALID_SETUP' });
    input.seats[1]!.id = 'HOST';
    expect(createGame(input)).toMatchObject({ ok: false, error: 'INVALID_SETUP' });
  });

  it('rejects invalid role IDs and allows the newly implemented Mayor and Drunk pool picks', () => {
    expect(createGame(lobby({ ...village, WEREWOLF_EXTRA: 1 } as RoleCounts)))
      .toMatchObject({ ok: false, error: 'INVALID_SETUP' });
    expect(createGame(lobby(roleCounts({ WEREWOLF: 1, MAYOR: 1, VILLAGER: 3 }))))
      .toMatchObject({ ok: true });
    const input = lobby(roleCounts({ WEREWOLF: 1, DRUNK: 1, VILLAGER: 3 }));
    input.settings.drunkPool = ['WEREWOLF', 'VAMPIRE'];
    expect(createGame(input)).toMatchObject({ ok: true });
    input.settings.drunkPool = ['TWINS'];
    expect(createGame(input)).toMatchObject({ ok: false, error: 'INVALID_SETUP' });
  });

  it('uses ordered seats, counts bots and produces identical seeded state', () => {
    const input = lobby(presetFor(4)!, 4);
    input.seats.reverse();
    input.seats[2]!.isBot = true;
    const first = unwrap(createGame(input));
    expect(first).toEqual(unwrap(createGame(input)));
    expect(first.state.players.map(({ id, seat, isBot }) => [id, seat, isBot]))
      .toEqual([['p4', 0, false], ['p3', 1, false], ['p2', 2, true], ['p1', 3, false]]);
    expect(first.state.rng.counter).toBeGreaterThan(0);
    expect(pendingDeadline(first.state)).toBe(90_100);
    expect(first.events).toEqual(first.state.log);
  });

  it('picks Drunk at setup, grants only the effective role and persists the pick', () => {
    const game = new Game({ WEREWOLF: 1, DRUNK: 1, VILLAGER: 4 }, { drunkPool: ['WEREWOLF'] });
    const id = game.id('DRUNK');
    const wolf = game.id('WEREWOLF');
    expect(game.player(id)).toMatchObject({ baseRole: 'DRUNK', effectiveRole: 'WEREWOLF', currentFaction: 'WEREWOLF' });
    expect(game.view(id)).toMatchObject({ self: { role: 'WEREWOLF', faction: 'WEREWOLF' }, wolfTeammates: [wolf] });
    expect(game.view(wolf).wolfTeammates).toEqual([id]);
    expect(game.view(id).currentTask).toMatchObject({ noise: { choices: expect.any(Array) } });
    expect(game.state.night!.noise.find(({ playerId }) => playerId === id)!.choices).toHaveLength(3);
    const reloaded = JSON.parse(JSON.stringify(game.state)) as GameState;
    expect(viewFor(reloaded, id)).toEqual(viewFor(game.state, id));
    expect(game.view(id).self).not.toHaveProperty('baseRole');
  });

  it('keeps inputs immutable and makes a replay identical after JSON round-trip', () => {
    const game = new Game(village);
    const [actorId] = game.ids('VILLAGER');
    const previous = game.state;
    const source = JSON.stringify(previous);
    const answer = previous.night!.noise.find(({ playerId }) => playerId === actorId)!.answer;
    const command = { type: 'ANSWER_NOISE', actorId: actorId!, answer } as const;
    const next = unwrap(applyCommand(previous, command, { now: 1 }));
    expect(JSON.stringify(previous)).toBe(source);
    expect(next).toEqual(unwrap(applyCommand(JSON.parse(source) as GameState, command, { now: 1 })));
    expect(next.events).toEqual(next.state.log.slice(previous.log.length));
    expect(applyCommand(next.state, command, { now: 0 })).toMatchObject({ ok: false, error: 'INVALID_TIME' });
    expect(applyCommand(previous, command, { now: 90_000 })).toMatchObject({ ok: false, error: 'DEADLINE_PASSED' });
    expect(unwrap(tick(previous, { now: 89_999 })).events).toEqual([]);
  });

  it('keeps disconnected seats alive and reconnects to the exact task', () => {
    const game = new Game(village);
    const target = game.id('VILLAGER');
    const view = game.view(target);
    game.act({ actorId: 'HOST', type: 'SET_CONNECTED', playerId: target, connected: false });
    expect(game.player(target).status).toBe('ALIVE');
    expect(viewFor(game.state, 'HOST')).toMatchObject({ disconnectedPlayerIds: [target] });
    game.act({ actorId: 'HOST', type: 'SET_CONNECTED', playerId: target, connected: true });
    expect(game.view(target)).toEqual(view);
    expect(viewFor(game.state, 'HOST')).toMatchObject({ disconnectedPlayerIds: [] });
  });
});

describe('noise and phase timers', () => {
  it('assigns one arithmetic task per living player per night, with distinct in-range choices', () => {
    const game = new Game({ WEREWOLF: 1, WITCH: 1, SEER: 1, VILLAGER: 3 });
    expect(game.state.night!.noise.map(({ playerId }) => playerId)).toEqual(game.ids());
    for (const task of game.state.night!.noise) {
      const role = game.player(task.playerId).effectiveRole;
      const max = role === 'WEREWOLF' ? 10 : role === 'VILLAGER' ? 30 : 20;
      expect(task.choices).toHaveLength(max === 30 ? 4 : 3);
      expect(new Set(task.choices).size).toBe(task.choices.length);
      expect(['+', '-']).toContain(task.operator);
      for (const value of [task.left, task.right, task.answer, ...task.choices]) {
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(max);
      }
      expect(task.choices).toContain(task.operator === '+' ? task.left + task.right : task.left - task.right);
      expect(game.view(task.playerId).currentTask).not.toHaveProperty('noise.answer');
    }
    game.night(game.id('VILLAGER')).startVoting().voteAll(() => null);
    expect(game.state.round).toBe(2);
    expect(game.state.night!.noise.map(({ playerId }) => playerId)).toEqual(game.ids());
    expect(game.state.night!.noise).toHaveLength(5);
  });

  it('keeps the same question after a wrong answer and allows completion only once', () => {
    const game = new Game(village);
    const { playerId, choices, answer } = game.state.night!.noise[0]!;
    const before = game.view(playerId).currentTask;
    if (before.kind !== 'NIGHT') throw new Error('Expected a night task');
    game.act({ actorId: playerId, type: 'ANSWER_NOISE', answer: choices.find((choice) => choice !== answer)! });
    expect(game.view(playerId).currentTask).toEqual({ ...before, noise: { ...before.noise, retries: 1 } });
    game.act({ actorId: playerId, type: 'ANSWER_NOISE', answer });
    expect(game.view(playerId).currentTask).toMatchObject({ noise: { completed: true, choices } });
    game.rejects({ actorId: playerId, type: 'ANSWER_NOISE', answer }, 'ALREADY_COMPLETED');
  });

  it('has no V30 night timer and starts voting after the discussion deadline', () => {
    const game = new Game(village, { ruleMode: 'V30' });
    expect(pendingDeadline(game.state)).toBeNull();
    const result = unwrap(tick(game.state, { now: 600_000 }));
    expect(result.state).toEqual(game.state);
    expect(result.events).toEqual([]);
    game.night(game.id('VILLAGER'));
    expect(pendingDeadline(game.state)).toBe(120_000);
    game.expires();
    expect(game.state.phase).toBe('VOTING');
    expect(pendingDeadline(game.state)).toBe(180_000);
  });

  it('starts voting only when readiness exceeds half of living seats', () => {
    const game = new Game(village);
    game.night(game.id('VILLAGER'));
    const [first, second, third] = game.ids() as [string, string, string, string];
    game.act({ actorId: first, type: 'READY_TO_VOTE' })
      .rejects({ actorId: first, type: 'READY_TO_VOTE' }, 'ALREADY_COMPLETED')
      .act({ actorId: second, type: 'READY_TO_VOTE' });
    expect(game.state.phase).toBe('DAY_DISCUSSION');
    game.act({ actorId: third, type: 'READY_TO_VOTE' });
    expect(game.state.phase).toBe('VOTING');
  });

  it('supports disabled readiness and records a host override', () => {
    const game = new Game(village, { readyToVote: false });
    game.night(game.id('VILLAGER'));
    game.rejects({ actorId: game.id('VILLAGER'), type: 'READY_TO_VOTE' }, 'FORBIDDEN')
      .rejects({ actorId: game.id('VILLAGER'), type: 'START_VOTING' }, 'FORBIDDEN');
    game.startVoting();
    expect(game.eventTypes()).toContain('HOST_STARTED_VOTING');
  });

  it('recomputes the ready majority when a non-ready seat is removed', () => {
    const game = new Game(village);
    game.night(game.id('VILLAGER'));
    const [first, second, third] = game.ids() as [string, string, string, string];
    game.act({ actorId: first, type: 'READY_TO_VOTE' }).act({ actorId: second, type: 'READY_TO_VOTE' }).remove(third);
    expect(game.state.phase).toBe('VOTING');
  });
});

it('scripts a complete game deterministically through two nights', () => {
  function play() {
    const game = new Game({ WEREWOLF: 1, SEER: 1, HUNTER: 1, VILLAGER: 4 }, {}, 'hai-đêm');
    const wolf = game.id('WEREWOLF');
    const hunter = game.id('HUNTER');
    game.night(game.id('VILLAGER')).startVoting().voteAll(() => null);
    game.state = JSON.parse(JSON.stringify(game.state)) as GameState;
    game.night(hunter).act({ actorId: hunter, type: 'HUNTER_SHOT', targetId: wolf });
    expect(game.state.victory).toMatchObject({ checkpoint: 'A', winners: [{ kind: 'VILLAGE' }] });
    expect(game.state.round).toBe(2);
    expect(game.checks()).toEqual(['A', 'B', 'A']);
    return game.state;
  }
  expect(play()).toEqual(play());
});
