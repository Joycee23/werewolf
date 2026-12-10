import { describe, expect, it } from 'vitest';
import { pendingDeadline, viewFor } from '@masoi/engine';
import type { GameState } from '@masoi/engine';
import { checkVictory } from '../src/victory.js';
import { Game } from './game.js';

describe('victory checkpoints and the Death Queue', () => {
  it('resolves all night attacks, checks A, publishes dawn and then opens the day', () => {
    const game = new Game({ WEREWOLF: 1, WITCH: 1, VILLAGER: 4 });
    const first = game.id('VILLAGER');
    const second = game.ids('VILLAGER')[1]!;
    game.chooseBite(first)
      .act({ actorId: game.id('WITCH'), type: 'USE_ABILITY', stepId: 'POTIONS', input: { poisonTargetId: second } });
    expect(game.checks()).toEqual([]);
    game.solveNoise();
    const types = game.eventTypes();
    expect(types.filter((type) => type === 'DEATH')).toHaveLength(2);
    expect(types.lastIndexOf('DEATH')).toBeLessThan(types.indexOf('DAWN'));
    expect(types.lastIndexOf('DEATH')).toBeLessThan(types.indexOf('VICTORY_CHECK'));
    expect(types.indexOf('VICTORY_CHECK')).toBeLessThan(types.indexOf('DEATH_REPORT'));
    expect(types.indexOf('DEATH_REPORT')).toBeLessThan(types.indexOf('DISCUSSION_STARTED'));
    expect(game.checks()).toEqual(['A']);
  });

  it('ends a game at A when Witch poison eliminates the last wolf before discussion', () => {
    const game = new Game({ WEREWOLF: 1, WITCH: 1, VILLAGER: 3 });
    const wolf = game.id('WEREWOLF');
    const victim = game.id('VILLAGER');
    game.chooseBite(victim)
      .act({ actorId: game.id('WITCH'), type: 'USE_ABILITY', stepId: 'POTIONS', input: { poisonTargetId: wolf } })
      .solveNoise();
    expect(game.state.phase).toBe('GAME_END');
    expect(game.state.victory).toEqual({
      checkpoint: 'A', winners: [{ kind: 'VILLAGE', playerIds: game.state.players
        .filter(({ baseRole }) => baseRole !== 'WEREWOLF').map(({ id }) => id) }],
    });
    expect(game.eventTypes()).not.toContain('DISCUSSION_STARTED');
    expect(pendingDeadline(game.state)).toBeNull();
  });

  it('waits for a night Hunter shot before A even when wolf parity appears satisfied', () => {
    const game = new Game({ WEREWOLF: 2, HUNTER: 1, VILLAGER: 2 }, { deathReveal: 'NO_REVEAL' });
    const hunter = game.id('HUNTER');
    const wolf = game.id('WEREWOLF');
    const observer = game.id('VILLAGER');
    game.night(hunter);
    expect(game.state.phase).toBe('NIGHT_DEATH_TRIGGERS');
    expect(game.checks()).toEqual([]);
    expect(viewFor(game.state, hunter)).toEqual({ kind: 'DEAD_SCREEN', shot: {
      targets: game.ids(), deadline: 90_000,
      targetNames: Object.fromEntries(game.state.players.filter(({ id }) => game.ids().includes(id))
        .map(({ id, name }) => [id, name])),
    } });
    expect(game.view(observer)).toMatchObject({ phase: 'NIGHT', deadline: null, currentTask: { kind: 'WAITING' } });
    const hostView = viewFor(game.state, 'HOST');
    expect(hostView).toMatchObject({ phase: 'NIGHT', pendingPlayerIds: [hunter], deadline: null });
    expect(hostView).not.toHaveProperty('shot');
    game.rejects({ actorId: observer, type: 'HUNTER_SHOT', targetId: wolf }, 'FORBIDDEN')
      .rejects({ actorId: hunter, type: 'HUNTER_SHOT', targetId: hunter }, 'INVALID_TARGET')
      .act({ actorId: hunter, type: 'HUNTER_SHOT', targetId: wolf });
    expect(game.checks()).toEqual(['A']);
    expect(game.state.victory).toBeNull();
    expect(game.state.phase).toBe('DAY_DISCUSSION');
    expect(game.player(wolf).status).toBe('DEAD');
    expect(game.view(observer).reports[0]!.deaths).toEqual([{ playerId: hunter }, { playerId: wolf }]);
    expect(viewFor(game.state, hunter)).toEqual({ kind: 'DEAD_SCREEN' });
  });

  it('gives a Hunter killed at the night deadline a bounded chance to shoot', () => {
    const game = new Game({ WEREWOLF: 1, HUNTER: 1, VILLAGER: 3 });
    const hunter = game.id('HUNTER');
    game.act({ actorId: game.id('WEREWOLF'), type: 'WOLF_PICK', targetId: hunter }).expires();
    expect(game.state.phase).toBe('NIGHT_DEATH_TRIGGERS');
    expect(pendingDeadline(game.state)).toBe(180_000);
    game.expires();
    expect(game.state.phase).toBe('DAY_DISCUSSION');
    expect(game.checks()).toEqual(['A']);
    expect(game.state.reports[0]!.deaths).toEqual([{ playerId: hunter, revealedRole: 'HUNTER' }]);
  });

  it('does not block a Hunter shot using ALL_ROLES Bodyguard protection', () => {
    const game = new Game({ WEREWOLF: 1, BODYGUARD: 1, HUNTER: 1, VILLAGER: 3 }, { bodyguardScope: 'ALL_ROLES' });
    const hunter = game.id('HUNTER');
    const guard = game.id('BODYGUARD');
    game.act({ actorId: guard, type: 'USE_ABILITY', stepId: 'PROTECT', input: { targetId: guard } }).night(hunter)
      .act({ actorId: hunter, type: 'HUNTER_SHOT', targetId: guard });
    expect(game.player(guard).status).toBe('DEAD');
  });

  it('finishes Judgment and its Hunter shot before running B and can end there', () => {
    const game = new Game({ WEREWOLF: 1, HUNTER: 1, VILLAGER: 4 }, {
      ruleMode: 'V30', votingSeconds: null, judgment: true, deathReveal: 'NO_REVEAL',
    });
    const hunter = game.id('HUNTER');
    const wolf = game.id('WEREWOLF');
    game.night(game.id('VILLAGER')).startVoting().voteAll(() => hunter);
    expect(game.checks()).toEqual(['A']);
    game.judgeAll(() => 'DEATH');
    expect(game.state.phase).toBe('DAY_DEATH_TRIGGERS');
    expect(game.checks()).toEqual(['A']);
    expect(pendingDeadline(game.state)).toBeNull();
    game.act({ actorId: hunter, type: 'HUNTER_SHOT', targetId: wolf });
    expect(game.state.victory).toMatchObject({ checkpoint: 'B', winners: [{ kind: 'VILLAGE' }] });
    expect(game.checks()).toEqual(['A', 'B']);
    expect(game.state.deathQueue).toEqual([]);
    expect(game.eventTypes().indexOf('DEATH')).toBeLessThan(game.eventTypes().indexOf('VICTORY_CHECK'));
  });

  it('keeps all tied executions in the same death chain and checks only after the queue clears', () => {
    const game = new Game({ WEREWOLF: 1, HUNTER: 1, VILLAGER: 4 }, {
      ruleMode: 'V30', votingSeconds: null, tieRule: 'ALL_DIE',
    });
    const hunter = game.id('HUNTER');
    const wolf = game.id('WEREWOLF');
    game.night(game.id('VILLAGER')).startVoting()
      .voteAll((voter) => voter === hunter ? hunter : voter === wolf ? wolf : null);
    expect(game.state.phase).toBe('DAY_DEATH_TRIGGERS');
    expect(game.checks()).toEqual(['A']);
    game.act({ actorId: hunter, type: 'HUNTER_SHOT', targetId: null });
    expect(game.player(hunter).status).toBe('DEAD');
    expect(game.player(wolf).status).toBe('DEAD');
    expect(game.state.victory?.checkpoint).toBe('B');
    expect(game.state.reports[1]!.deaths.map(({ playerId }) => playerId).sort()).toEqual([hunter, wolf].sort());
  });

  it('times out a V31 daytime Hunter prompt without creating a shot', () => {
    const game = new Game({ WEREWOLF: 1, HUNTER: 1, VILLAGER: 4 });
    const hunter = game.id('HUNTER');
    game.night(game.id('VILLAGER')).startVoting().voteAll(() => hunter);
    expect(game.state.phase).toBe('DAY_DEATH_TRIGGERS');
    expect(pendingDeadline(game.state)).toBe(45_000);
    game.expires();
    expect(game.state.phase).toBe('NIGHT');
    expect(game.checks()).toEqual(['A', 'B']);
    expect(game.state.reports[1]!.deaths).toEqual([{ playerId: hunter, revealedRole: 'HUNTER' }]);
  });

  it('does not check victory on host removal mid-phase', () => {
    const game = new Game({ WEREWOLF: 1, VILLAGER: 3 });
    game.remove(game.id('WEREWOLF'));
    expect(game.state.phase).toBe('NIGHT');
    expect(game.checks()).toEqual([]);
    game.solveNoise();
    expect(game.state.victory?.checkpoint).toBe('A');
  });

  it('ends at the checkpoint with no winners when everyone dies', () => {
    const game = new Game({ WEREWOLF: 1, VILLAGER: 3 }, { ruleMode: 'V30', votingSeconds: null, tieRule: 'ALL_DIE' });
    game.night(game.id('VILLAGER')).startVoting().voteAll((voter) => voter);
    expect(game.state.victory).toEqual({ checkpoint: 'B', winners: [] });
    expect(game.ids()).toEqual([]);
  });
});

describe('checkpoint evaluation for gated roles', () => {
  function simultaneousConditions(winnerMode: 'MULTIPLE' | 'EXCLUSIVE') {
    const game = new Game({ WEREWOLF: 1, VILLAGER: 3 }, { winnerMode });
    const [leader, villager, extra] = game.ids('VILLAGER') as [string, string, string];
    const wolf = game.id('WEREWOLF');
    Object.assign(game.player(leader), { baseRole: 'CULT_LEADER', effectiveRole: 'CULT_LEADER', currentFaction: 'NEUTRAL' });
    game.player(extra).status = 'DEAD';
    game.player(villager).inCult = true;
    game.player(wolf).inCult = true;
    return { game, leader, wolf };
  }

  it('returns simultaneous compatible cult and parity winners in MULTIPLE mode', () => {
    const { game, leader, wolf } = simultaneousConditions('MULTIPLE');
    expect(checkVictory(game.state, 'A')).toBe(true);
    expect(game.state.victory?.winners).toEqual([{ kind: 'CULT', playerIds: [leader] }, { kind: 'WEREWOLF', playerIds: [wolf] }]);
  });

  it('uses priority to make the neutral winner exclusive in EXCLUSIVE mode', () => {
    const { game, leader } = simultaneousConditions('EXCLUSIVE');
    expect(checkVictory(game.state, 'A')).toBe(true);
    expect(game.state.victory?.winners).toEqual([{ kind: 'CULT', playerIds: [leader] }]);
  });

  it('uses the v3.1 exclusive Tanner victory over the older MULTIPLE ruling', () => {
    const game = new Game({ WEREWOLF: 1, VILLAGER: 3 });
    const [tanner, , extra] = game.ids('VILLAGER') as [string, string, string];
    Object.assign(game.player(tanner), { baseRole: 'TANNER', effectiveRole: 'TANNER', currentFaction: 'NEUTRAL', status: 'DEAD' });
    game.player(extra).status = 'DEAD';
    game.state.resolution = { period: 'DAY', prompt: null, deaths: [{ victim: tanner, cause: 'VOTE', protectable: false }] };
    expect(checkVictory(game.state, 'B')).toBe(true);
    expect(game.state.victory?.winners).toEqual([{ kind: 'TANNER', playerIds: [tanner] }]);
  });

  it('uses original opposing factions for Vampire when checking the Lovers team', () => {
    const game = new Game({ WEREWOLF: 1, VILLAGER: 3 });
    const wolf = game.id('WEREWOLF');
    const [vampire, lover, extra] = game.ids('VILLAGER') as [string, string, string];
    Object.assign(game.player(vampire), { baseRole: 'VAMPIRE', effectiveRole: 'VAMPIRE', currentFaction: 'NEUTRAL' });
    Object.assign(game.player(wolf), { team: 'LOVERS', loverId: lover });
    Object.assign(game.player(lover), { team: 'LOVERS', loverId: wolf });
    game.player(extra).status = 'DEAD';
    expect(checkVictory(game.state, 'A')).toBe(false);
    game.player(vampire).status = 'DEAD';
    expect(checkVictory(game.state, 'B')).toBe(true);
    expect(game.state.victory?.winners).toEqual([{ kind: 'LOVERS', playerIds: [wolf, lover].sort() }]);
  });
});

describe('filtered player, admin and post-game views', () => {
  it('sends a Villager no other roles or private state, and gives Host only administrative data', () => {
    const game = new Game({ WEREWOLF: 2, SEER: 1, WITCH: 1, VILLAGER: 3 }, { deathReveal: 'NO_REVEAL' });
    const villager = game.id('VILLAGER');
    const [first, second] = game.ids('WEREWOLF') as [string, string];
    game.act({ actorId: second, type: 'WOLF_PICK', targetId: villager });
    expect(game.view(first).wolfTeammates).toEqual([second]);
    expect(game.view(first).currentTask).toMatchObject({ steps: expect.arrayContaining([
      expect.objectContaining({ kind: 'WOLF_TARGET',
        teammatePicks: [{ playerId: second, targetId: villager, confirmed: false }] }),
    ]) });
    expect(game.view(villager)).not.toHaveProperty('wolfTeammates');
    const serialized = JSON.stringify(game.view(villager));
    for (const hidden of ['WEREWOLF', 'SEER', 'WITCH', 'effectiveRole', 'baseRole', 'rng', 'answer', 'log', 'teammatePicks']) {
      expect(serialized).not.toContain(hidden);
    }
    expect(game.view(villager).seats).toEqual(game.state.players.map(({ id, seat, name, status }) => ({ id, seat, name, status })));
    const host = viewFor(game.state, 'HOST');
    expect(host).toMatchObject({ kind: 'HOST', pendingPlayerIds: game.ids() });
    expect(host).not.toHaveProperty('night');
    expect(host).not.toHaveProperty('roles');
    expect(host).not.toHaveProperty('privateResults');
    if (host.kind !== 'HOST') throw new Error('Expected host view');
    expect(host.seats.every((seat) => Object.keys(seat).length === 4)).toBe(true);
    expect(host.settings.roles).toEqual(game.state.settings.roles);
    host.settings.roles.SEER = 0;
    expect(game.state.settings.roles.SEER).toBe(1);
  });

  it.each(['REVEAL', 'NO_REVEAL'] as const)('reveals deaths according to %s and hard-isolates dead reconnects', (deathReveal) => {
    const game = new Game({ WEREWOLF: 1, SEER: 1, VILLAGER: 4 }, { deathReveal });
    const victim = game.id('SEER');
    const observer = game.id('VILLAGER');
    game.night(victim);
    expect(viewFor(game.state, victim)).toEqual({ kind: 'DEAD_SCREEN' });
    const report = game.view(observer).reports[0]!.deaths;
    expect(report).toEqual([deathReveal === 'REVEAL' ? { playerId: victim, revealedRole: 'SEER' } : { playerId: victim }]);
    game.startVoting();
    game.rejects({ actorId: victim, type: 'SELECT_VOTE', targetId: observer }, 'NOT_ALIVE')
      .act({ actorId: 'HOST', type: 'SET_CONNECTED', playerId: victim, connected: false })
      .act({ actorId: 'HOST', type: 'SET_CONNECTED', playerId: victim, connected: true });
    const reloaded = JSON.parse(JSON.stringify(game.state)) as GameState;
    expect(viewFor(reloaded, victim)).toEqual({ kind: 'DEAD_SCREEN' });
    const host = viewFor(game.state, 'HOST');
    expect(host).not.toMatchObject({ seats: expect.arrayContaining([expect.objectContaining({ revealedRole: expect.anything() })]) });
  });

  it('removes a living Hunter without triggers or a role reveal', () => {
    const game = new Game({ WEREWOLF: 1, HUNTER: 1, VILLAGER: 4 });
    const hunter = game.id('HUNTER');
    game.remove(hunter);
    expect(viewFor(game.state, hunter)).toEqual({ kind: 'DEAD_SCREEN' });
    expect(game.view(game.id('VILLAGER')).seats.find(({ id }) => id === hunter))
      .toEqual({ id: hunter, seat: game.player(hunter).seat, name: game.player(hunter).name, status: 'REMOVED' });
    expect(game.state.resolution).toBeNull();
  });

  it('lets host removal cancel an unanswered V30 Hunter prompt without revealing the role', () => {
    const game = new Game({ WEREWOLF: 1, HUNTER: 1, VILLAGER: 4 }, { ruleMode: 'V30' });
    const hunter = game.id('HUNTER');
    game.night(hunter);
    expect(pendingDeadline(game.state)).toBeNull();
    game.remove(hunter);
    expect(game.state.phase).toBe('DAY_DISCUSSION');
    expect(game.state.reports[0]!.deaths).toEqual([]);
    expect(viewFor(game.state, hunter)).toEqual({ kind: 'DEAD_SCREEN' });
  });

  it.each([true, false])('reveals the final role map to everyone with showHistory=%s', (showHistory) => {
    const game = new Game({ WEREWOLF: 1, SEER: 1, VILLAGER: 4 }, { showHistory, deathReveal: 'NO_REVEAL' });
    const wolf = game.id('WEREWOLF');
    const seer = game.id('SEER');
    const dead = game.id('VILLAGER');
    game.act({ actorId: seer, type: 'USE_ABILITY', stepId: 'INSPECT', input: { targetId: wolf } })
      .night(dead).startVoting().voteAll(() => wolf);
    expect(game.state.log.some(({ entry }) => entry.type === 'SEER_RESULT')).toBe(true);
    for (const viewer of ['HOST', seer, dead]) {
      const view = viewFor(game.state, viewer);
      if (view.kind !== 'GAME_END') throw new Error('Expected end view');
      expect(view.roles).toHaveLength(6);
      expect(view.roles.find(({ id }) => id === wolf)).toMatchObject({ baseRole: 'WEREWOLF', effectiveRole: 'WEREWOLF' });
      expect(view.winners).toMatchObject([{ kind: 'VILLAGE' }]);
      if (!showHistory) {
        expect(view).not.toHaveProperty('history');
      } else {
        const historyTypes = view.history?.map(({ type }) => type);
        expect(historyTypes?.includes('GAME_ENDED')).toBe(viewer !== dead);
        if (viewer === dead) expect(historyTypes).not.toContain('VOTE_PUBLISHED');
        expect(historyTypes).not.toContain('ROLE_ASSIGNED');
        expect(historyTypes).not.toContain('NIGHT_TASKS_BUILT');
        expect(historyTypes?.includes('SEER_RESULT')).toBe(viewer === seer);
      }
    }
  });
});
