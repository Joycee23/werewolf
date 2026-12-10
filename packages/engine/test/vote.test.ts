import { describe, expect, it } from 'vitest';
import { pendingDeadline, viewFor } from '@masoi/engine';
import type { GameSettings } from '@masoi/shared';
import { Game } from './game.js';

function voting(overrides: Partial<GameSettings> = {}) {
  const game = new Game({ WEREWOLF: 1, VILLAGER: 6 }, overrides);
  return game.night(game.id('VILLAGER')).startVoting();
}

describe('V30 votes', () => {
  it('locks indefinitely without a deadline or an unlock', () => {
    const game = voting({ ruleMode: 'V30', votingSeconds: null });
    const first = game.id('VILLAGER');
    const wolf = game.id('WEREWOLF');
    expect(pendingDeadline(game.state)).toBeNull();
    game.rejects({ actorId: first, type: 'LOCK_VOTE' }, 'VOTE_NOT_SELECTED')
      .vote(first, wolf)
      .rejects({ actorId: first, type: 'UNLOCK_VOTE' }, 'VOTE_LOCKED')
      .rejects({ actorId: first, type: 'SELECT_VOTE', targetId: null }, 'VOTE_LOCKED');
    for (const actorId of game.ids().filter((id) => id !== first)) game.vote(actorId, null);
    expect(game.state.victory).toMatchObject({ checkpoint: 'B', winners: [{ kind: 'VILLAGE' }] });
  });

  it('permits unlock and reselect until deadline and counts only locked votes', () => {
    const game = voting({ ruleMode: 'V30' });
    const [first, second, target] = game.ids('VILLAGER') as [string, string, string];
    const wolf = game.id('WEREWOLF');
    game.vote(first, wolf)
      .act({ actorId: first, type: 'UNLOCK_VOTE' })
      .act({ actorId: first, type: 'SELECT_VOTE', targetId: target })
      .vote(second, wolf);
    expect(game.view(second).currentTask).toMatchObject({ ballot: { selection: wolf, locked: true, canUnlock: true } });
    expect(game.view(target).votes).toEqual([]);
    game.expires();
    expect(game.player(wolf).status).toBe('DEAD');
    expect(game.player(target).status).toBe('ALIVE');
    const ballots = game.state.publishedVotes[0]!.ballots;
    expect(ballots.find(({ voterId }) => voterId === first)!.selection).toBeNull();
    expect(ballots.find(({ voterId }) => voterId === second)!.selection).toBe(wolf);
  });

  it('retains the timed unlock window after everyone locks', () => {
    const game = voting({ ruleMode: 'V30' });
    game.voteAll(() => null);
    expect(game.state.phase).toBe('VOTING');
    const first = game.id('VILLAGER');
    const target = game.id('WEREWOLF');
    game.act({ actorId: first, type: 'UNLOCK_VOTE' }).vote(first, target).expires();
    expect(game.player(target).status).toBe('DEAD');
  });

  it.each(['ALL_LIVE', 'ALL_DIE'] as const)('applies %s for a normal tie without a revote', (tieRule) => {
    const game = voting({ ruleMode: 'V30', votingSeconds: null, tieRule });
    const [first, second] = game.ids('VILLAGER') as [string, string];
    game.voteAll((voter) => voter === first ? first : voter === second ? second : null);
    expect(game.state.phase).toBe('NIGHT');
    expect(game.state.publishedVotes).toHaveLength(1);
    expect(game.player(first).status).toBe(tieRule === 'ALL_DIE' ? 'DEAD' : 'ALIVE');
    expect(game.player(second).status).toBe(tieRule === 'ALL_DIE' ? 'DEAD' : 'ALIVE');
  });

  it('sends all highest candidates to Judgment and resolves each independently', () => {
    const game = voting({ ruleMode: 'V30', votingSeconds: null, judgment: true });
    const [first, second, lower] = game.ids('VILLAGER') as [string, string, string];
    game.voteAll((voter) => voter === first ? first : voter === second ? second : null);
    expect(game.state.phase).toBe('JUDGMENT');
    expect(game.state.vote!.candidates).toEqual([first, second]);
    expect(game.view(lower).currentTask).toMatchObject({
      kind: 'JUDGMENT', candidates: [{ candidateId: first }, { candidateId: second }],
    });
    expect(game.checks()).toEqual(['A']);
    game.judgeAll((candidate) => candidate === first ? 'DEATH' : 'LIFE');
    expect(game.player(first).status).toBe('DEAD');
    expect(game.player(second).status).toBe('ALIVE');
    expect(game.player(lower).status).toBe('ALIVE');
    expect(game.checks()).toEqual(['A', 'B']);
  });

  it.each(['ALL_LIVE', 'ALL_DIE'] as const)('uses %s independently for tied judgments', (judgmentTieRule) => {
    const game = voting({ ruleMode: 'V30', judgment: true, judgmentTieRule, tieRule: 'ALL_LIVE' });
    const [first, second] = game.ids('VILLAGER') as [string, string];
    game.vote(first, first).vote(second, second).expires();
    for (const candidateId of [first, second]) {
      game.act({ actorId: first, type: 'SELECT_JUDGMENT', candidateId, choice: 'DEATH' })
        .act({ actorId: first, type: 'LOCK_VOTE', candidateId })
        .act({ actorId: second, type: 'SELECT_JUDGMENT', candidateId, choice: 'LIFE' })
        .act({ actorId: second, type: 'LOCK_VOTE', candidateId });
    }
    game.act({ actorId: first, type: 'UNLOCK_VOTE', candidateId: second })
      .act({ actorId: first, type: 'LOCK_VOTE', candidateId: second }).expires();
    expect(game.player(first).status).toBe(judgmentTieRule === 'ALL_DIE' ? 'DEAD' : 'ALIVE');
    expect(game.player(second).status).toBe(judgmentTieRule === 'ALL_DIE' ? 'DEAD' : 'ALIVE');
  });

  it('skips Judgment when the main vote has no highest candidate', () => {
    const game = voting({ ruleMode: 'V30', votingSeconds: null, judgment: true, tieRule: 'ALL_DIE' });
    game.voteAll(() => null);
    expect(game.state.phase).toBe('NIGHT');
    expect(game.state.reports[1]!.deaths).toEqual([]);
  });
});

describe('V31 votes', () => {
  it('locks permanently and elects the highest vote even without a majority', () => {
    const game = voting();
    const [first, second] = game.ids('VILLAGER') as [string, string];
    const wolf = game.id('WEREWOLF');
    game.vote(first, wolf).rejects({ actorId: first, type: 'UNLOCK_VOTE' }, 'VOTE_LOCKED')
      .act({ actorId: second, type: 'SELECT_VOTE', targetId: second }).expires();
    expect(game.player(wolf).status).toBe('DEAD');
    expect(game.state.victory?.checkpoint).toBe('B');
  });

  it('revotes once with only the tied candidates and all living voters', () => {
    const game = voting();
    const [first, second, other] = game.ids('VILLAGER') as [string, string, string];
    game.voteAll((voter) => voter === first ? first : voter === second ? second : null);
    expect(game.state.phase).toBe('REVOTE');
    expect(pendingDeadline(game.state)).toBe(45_000);
    expect(game.view(other).currentTask).toMatchObject({ candidates: [first, second], ballot: { locked: false } });
    game.rejects({ actorId: other, type: 'SELECT_VOTE', targetId: other }, 'INVALID_TARGET');
    game.vote(other, second).expires();
    expect(game.player(second).status).toBe('DEAD');
    expect(game.player(first).status).toBe('ALIVE');
    expect(game.state.phase).toBe('NIGHT');
  });

  it('skips all executions on another tie even with ALL_DIE configured', () => {
    const game = voting({ tieRule: 'ALL_DIE' });
    const [first, second] = game.ids('VILLAGER') as [string, string];
    const tied = (voter: string) => voter === first ? first : voter === second ? second : null;
    game.voteAll(tied).voteAll(tied);
    expect(game.state.phase).toBe('NIGHT');
    expect(game.state.publishedVotes.map(({ stage }) => stage)).toEqual(['VOTING', 'REVOTE']);
    expect(game.state.reports[1]!.deaths).toEqual([]);
  });

  it('invalidates a removed candidate and keeps a submitted vote locked as abstention', () => {
    const game = voting();
    const [first, target] = game.ids('VILLAGER') as [string, string];
    game.vote(first, target).remove(target);
    expect(game.view(first).currentTask).toMatchObject({ ballot: { locked: true, selection: null } });
    expect(game.view(first).currentTask).not.toMatchObject({ candidates: expect.arrayContaining([target]) });
    expect(viewFor(game.state, target)).toEqual({ kind: 'DEAD_SCREEN' });
    game.expires();
    expect(game.state.publishedVotes[0]!.ballots.find(({ voterId }) => voterId === first)?.selection).toBeNull();
  });
});
