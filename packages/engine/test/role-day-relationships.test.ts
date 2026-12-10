import { describe, expect, it } from 'vitest';
import { pendingDeadline, viewFor } from '@masoi/engine';
import type { AbilityInput } from '@masoi/shared';
import { Game } from './game.js';

function use(game: Game, actorId: string, stepId: string, input: AbilityInput) {
  return game.act({ actorId, type: 'USE_ABILITY', stepId, input });
}

describe('Cupid, Lovers and Twins', () => {
  it('links two same-faction Lovers privately, including Cupid, and propagates a bite through Hunter', () => {
    const game = new Game({ WEREWOLF: 1, HUNTER: 1, CUPID: 1, BODYGUARD: 1, VILLAGER: 4 }, {
      deathReveal: 'NO_REVEAL', bodyguardScope: 'ALL_ROLES',
    });
    const cupid = game.id('CUPID');
    const hunter = game.id('HUNTER');
    const guard = game.id('BODYGUARD');
    const wolf = game.id('WEREWOLF');
    expect(game.steps(cupid)).toMatchObject([{ kind: 'CUPID', targetCount: 2 }]);
    game.rejects({ actorId: cupid, type: 'USE_ABILITY', stepId: 'PAIR_LOVERS', input: { targetIds: [hunter, hunter] } }, 'INVALID_TARGET');
    use(game, cupid, 'PAIR_LOVERS', { targetIds: [cupid, hunter] });
    expect(game.view(cupid).loverId).toBe(hunter);
    expect(game.view(hunter).loverId).toBe(cupid);
    expect(game.player(hunter).team).toBeNull();
    expect(game.view(guard)).not.toHaveProperty('loverId');
    use(game, guard, 'PROTECT', { targetId: hunter }).night(cupid);
    expect(game.state.phase).toBe('NIGHT_DEATH_TRIGGERS');
    expect(viewFor(game.state, hunter)).toMatchObject({ kind: 'DEAD_SCREEN', shot: { targets: expect.arrayContaining([wolf]) } });
    expect(game.checks()).toEqual([]);
    game.act({ actorId: hunter, type: 'HUNTER_SHOT', targetId: wolf });
    expect(game.state.resolution!.deaths.map(({ victim, cause }) => [victim, cause]))
      .toEqual([[cupid, 'WOLF'], [hunter, 'LOVER'], [wolf, 'HUNTER']]);
    expect(game.checks()).toEqual(['A']);
    expect(game.state.victory).toMatchObject({ checkpoint: 'A', winners: [{ kind: 'VILLAGE' }] });
    expect(game.state.reports[0]!.deaths).toEqual([cupid, hunter, wolf].map((playerId) => ({ playerId })));
  });

  it('removes an opposing Lover from the pack before it finalizes and excludes the pair from parity', () => {
    const game = new Game({ WEREWOLF: 2, CUPID: 1, VILLAGER: 4 });
    const [wolf, loverWolf] = game.ids('WEREWOLF') as [string, string];
    const [loverVillage, victim, spareOne, spareTwo] = game.ids('VILLAGER') as [string, string, string, string];
    game.chooseBite(victim);
    expect(game.state.night!.pack.finalized).toBe(false);
    const cupid = game.id('CUPID');
    use(game, cupid, 'PAIR_LOVERS', { targetIds: [loverWolf, loverVillage] });
    expect(game.view(loverWolf)).not.toHaveProperty('wolfTeammates');
    expect(game.steps(loverWolf)).toEqual([]);
    expect(game.view(wolf).wolfTeammates).toEqual([]);
    expect(game.state.night!.pack.finalized).toBe(true);
    game.solveNoise();
    expect(game.state.phase).toBe('DAY_DISCUSSION');
    game.startVoting().voteAll(() => spareTwo).night(cupid);
    expect(game.state.victory).toMatchObject({ winners: [{ kind: 'WEREWOLF', playerIds: [wolf] }] });
    expect(game.player(spareOne).status).toBe('ALIVE');
  });

  it('D-28: removing a Lover kills the partner at the next resolution through the Death Queue', () => {
    const game = new Game({ WEREWOLF: 1, CUPID: 1, SEER: 1, VILLAGER: 3 });
    const cupid = game.id('CUPID');
    const [loverA, loverB, bystander] = game.ids('VILLAGER') as [string, string, string];
    use(game, cupid, 'PAIR_LOVERS', { targetIds: [loverA, loverB] });
    game.remove(loverA);
    expect(game.player(loverB).status).toBe('ALIVE');
    game.chooseBite(bystander).skipAbilities().solveNoise();
    expect(game.player(loverA).status).toBe('REMOVED');
    expect(game.player(loverB).status).toBe('DEAD');
    expect(game.state.resolution!.deaths.map(({ victim, cause }) => [victim, cause]))
      .toEqual(expect.arrayContaining([[loverB, 'LOVER'], [bystander, 'WOLF']]));
    expect(game.state.reports.at(-1)!.deaths.map(({ playerId }) => playerId)).not.toContain(loverA);
  });

  it('awards opposing Lovers when they are the last two after simultaneous deaths', () => {
    const game = new Game({ WEREWOLF: 1, CUPID: 1, VAMPIRE: 1, WITCH: 1, VILLAGER: 1 });
    const cupid = game.id('CUPID');
    const wolf = game.id('WEREWOLF');
    const vampire = game.id('VAMPIRE');
    const witch = game.id('WITCH');
    const village = game.id('VILLAGER');
    use(game, cupid, 'PAIR_LOVERS', { targetIds: [wolf, village] });
    use(game, vampire, 'VAMPIRE_ATTACK', { targetId: witch });
    use(game, witch, 'POTIONS', { poisonTargetId: vampire });
    // The pending attacks both resolve even when one actor dies to the other's attack.
    game.remove(cupid).solveNoise();
    expect(game.state.victory).toEqual({
      checkpoint: 'A', winners: [{ kind: 'LOVERS', playerIds: [wolf, village].sort() }],
    });
  });

  it('shows the two Twins and their permanent red warning privately', () => {
    const game = new Game({ WEREWOLF: 1, TWINS: 2, VILLAGER: 4 });
    const [one, two] = game.ids('TWINS') as [string, string];
    const observer = game.id('VILLAGER');
    expect(game.view(one)).toMatchObject({ twinId: two, roleWarning: { tone: 'RED', message: expect.stringContaining('Sinh Đôi') } });
    expect(game.view(two)).toMatchObject({ twinId: one, roleWarning: { tone: 'RED' } });
    expect(game.view(observer)).not.toHaveProperty('twinId');
    expect(game.view(observer)).not.toHaveProperty('roleWarning');
    game.night(observer).startVoting().voteAll(() => null);
    expect(game.view(one)).toMatchObject({ twinId: two, roleWarning: { tone: 'RED' } });
  });
});

describe('Prince, Mayor, Idiot and Tanner', () => {
  it.each([false, true])('Prince cancels the entire execution under NO_REVEAL (Judgment %s)', (judgment) => {
    const game = new Game({ WEREWOLF: 1, PRINCE: 1, VILLAGER: 5 }, {
      ruleMode: 'V30', votingSeconds: null, judgment, tieRule: 'ALL_DIE', deathReveal: 'NO_REVEAL',
    });
    const prince = game.id('PRINCE');
    const [victim, other] = game.ids('VILLAGER') as [string, string];
    game.night(victim).startVoting().voteAll((voter) => voter === prince ? other : voter === other ? prince : null);
    if (judgment) game.judgeAll(() => 'DEATH');
    expect(game.player(prince).status).toBe('ALIVE');
    expect(game.player(other).status).toBe('ALIVE');
    expect(game.view(other).seats.find(({ id }) => id === prince)).toMatchObject({ revealedRole: 'PRINCE' });
    expect(game.state.reports.at(-1)).toMatchObject({ period: 'DAY', deaths: [] });
    expect(game.state.phase).toBe('NIGHT');
    expect(game.checks()).toEqual(['A', 'B']);
  });

  it('allows a public, irreversible Mayor reveal in voting and doubles the vote weight', () => {
    const game = new Game({ WEREWOLF: 1, MAYOR: 1, VILLAGER: 5 }, { deathReveal: 'NO_REVEAL' });
    const mayor = game.id('MAYOR');
    const wolf = game.id('WEREWOLF');
    const [victim, other] = game.ids('VILLAGER') as [string, string];
    game.rejects({ actorId: mayor, type: 'REVEAL_ROLE' }, 'INVALID_PHASE').night(victim);
    expect(game.view(mayor).canRevealRole).toBe(true);
    expect(game.view(other)).not.toHaveProperty('canRevealRole');
    game.startVoting().act({ actorId: mayor, type: 'REVEAL_ROLE' });
    game.rejects({ actorId: mayor, type: 'REVEAL_ROLE' }, 'ALREADY_COMPLETED');
    expect(game.view(mayor)).not.toHaveProperty('canRevealRole');
    expect(game.view(other).seats.find(({ id }) => id === mayor)).toMatchObject({ revealedRole: 'MAYOR' });
    game.voteAll((voter) => voter === mayor ? wolf : voter === wolf ? other : null);
    expect(game.state.victory).toMatchObject({ checkpoint: 'B', winners: [{ kind: 'VILLAGE' }] });
    expect(game.state.publishedVotes[0]!.ballots.find(({ voterId }) => voterId === mayor)?.weight).toBe(2);
    expect(game.player(other).status).toBe('ALIVE');
  });

  it('weights a hidden Mayor vote as one', () => {
    const game = new Game({ WEREWOLF: 1, MAYOR: 1, VILLAGER: 5 });
    const mayor = game.id('MAYOR');
    const target = game.id('WEREWOLF');
    game.night(game.id('VILLAGER')).startVoting().voteAll((voter) => voter === mayor ? target : null);
    expect(game.state.publishedVotes[0]!.ballots.find(({ voterId }) => voterId === mayor)?.weight).toBe(1);
  });

  it.each(['V31', 'V30'] as const)('holds %s timed voting for Idiot and freezes other ballots', (ruleMode) => {
    const game = new Game({ WEREWOLF: 1, IDIOT: 1, VILLAGER: 5 }, { ruleMode });
    const idiot = game.id('IDIOT');
    const wolf = game.id('WEREWOLF');
    const [victim, observer] = game.ids('VILLAGER') as [string, string];
    game.night(victim).startVoting();
    expect(game.view(idiot).currentTask).toMatchObject({ kind: 'VOTE', canAbstain: false });
    game.rejects({ actorId: idiot, type: 'SELECT_VOTE', targetId: null }, 'INVALID_TARGET')
      .act({ actorId: idiot, type: 'SELECT_VOTE', targetId: wolf }).expires();
    expect(game.state.phase).toBe('VOTING');
    expect(pendingDeadline(game.state)).toBeNull();
    expect(viewFor(game.state, 'HOST')).toMatchObject({ pendingPlayerIds: [idiot] });
    game.rejects({ actorId: observer, type: 'SELECT_VOTE', targetId: wolf }, 'VOTE_LOCKED')
      .act({ actorId: idiot, type: 'LOCK_VOTE' });
    expect(game.state.victory).toMatchObject({ checkpoint: 'B', winners: [{ kind: 'VILLAGE' }] });
  });

  it('lets Mayor reveal while Idiot is still voting and keeps submitted weight frozen', () => {
    const game = new Game({ WEREWOLF: 1, IDIOT: 1, MAYOR: 1, VILLAGER: 4 });
    const mayor = game.id('MAYOR');
    const idiot = game.id('IDIOT');
    const wolf = game.id('WEREWOLF');
    game.night(game.id('VILLAGER')).startVoting().vote(mayor, wolf).expires();
    expect(game.view(mayor).canRevealRole).toBe(true);
    game.act({ actorId: mayor, type: 'REVEAL_ROLE' }).vote(idiot, wolf);
    expect(game.player(mayor).revealedRole).toBe('MAYOR');
    expect(game.state.publishedVotes[0]!.ballots.find(({ voterId }) => voterId === mayor)?.weight).toBe(1);
  });

  it('lets host removal unblock a timed vote held open by Idiot', () => {
    const game = new Game({ WEREWOLF: 1, IDIOT: 1, VILLAGER: 5 });
    const idiot = game.id('IDIOT');
    game.night(game.id('VILLAGER')).startVoting().expires().remove(idiot);
    expect(game.state.phase).toBe('NIGHT');
    expect(game.checks()).toEqual(['A', 'B']);
  });

  it.each(['MULTIPLE', 'EXCLUSIVE'] as const)('awards only Tanner for a simultaneous parity and execution win in %s', (winnerMode) => {
    const game = new Game({ WEREWOLF: 1, TANNER: 1, VILLAGER: 3 }, {
      ruleMode: 'V30', votingSeconds: null, tieRule: 'ALL_DIE', winnerMode,
    });
    const tanner = game.id('TANNER');
    const [victim, executed] = game.ids('VILLAGER') as [string, string];
    game.night(victim).startVoting().voteAll((voter) => voter === tanner ? executed : voter === executed ? tanner : null);
    expect(game.state.resolution!.deaths.map(({ victim: id }) => id)).toEqual(expect.arrayContaining([tanner, executed]));
    expect(game.state.victory).toEqual({ checkpoint: 'B', winners: [{ kind: 'TANNER', playerIds: [tanner] }] });
  });

  it('awards Tanner for Judgment and gives no win for a wolf kill', () => {
    const counts = { WEREWOLF: 1, TANNER: 1, VILLAGER: 4 };
    const execution = new Game(counts, { ruleMode: 'V30', votingSeconds: null, judgment: true });
    const tanner = execution.id('TANNER');
    execution.night(execution.id('VILLAGER')).startVoting().voteAll(() => tanner).judgeAll(() => 'DEATH');
    expect(execution.state.victory).toEqual({ checkpoint: 'B', winners: [{ kind: 'TANNER', playerIds: [tanner] }] });
    const bite = new Game(counts);
    bite.night(bite.id('TANNER'));
    expect(bite.state.victory).toBeNull();
  });
});

describe('Cult Leader, Doppelganger and Drunk', () => {
  it.each(['MULTIPLE', 'EXCLUSIVE'] as const)('resolves a Cult and Wolf parity win in %s after all attacks', (winnerMode) => {
    const game = new Game({ WEREWOLF: 1, CULT_LEADER: 1, VILLAGER: 3 }, { winnerMode });
    const cult = game.id('CULT_LEADER');
    const wolf = game.id('WEREWOLF');
    const [victim, later, recruit] = game.ids('VILLAGER') as [string, string, string];
    game.rejects({ actorId: cult, type: 'USE_ABILITY', stepId: 'RECRUIT', input: { targetId: cult } }, 'INVALID_TARGET');
    use(game, cult, 'RECRUIT', { targetId: wolf }).night(victim);
    expect(game.player(wolf)).toMatchObject({ inCult: true, currentFaction: 'WEREWOLF', effectiveRole: 'WEREWOLF' });
    expect(game.view(wolf).privateResults).toEqual([]);
    expect(game.view(wolf)).not.toHaveProperty('inCult');
    expect(game.view(cult).privateResults).toEqual([{ type: 'CULT_RECRUITED', round: 1, targetId: wolf }]);
    game.startVoting().voteAll(() => null);
    use(game, cult, 'RECRUIT', { targetId: recruit }).night(later);
    const winners = [{ kind: 'CULT', playerIds: [cult] }];
    if (winnerMode === 'MULTIPLE') winners.push({ kind: 'WEREWOLF', playerIds: [wolf] });
    expect(game.state.victory).toEqual({ checkpoint: 'A', winners });
    expect(game.player(recruit).currentFaction).toBe('VILLAGE');
    expect(game.player(recruit).privateResults).toEqual([]);
  });

  it('does not transfer Cult membership when a recruit or the leader dies', () => {
    const game = new Game({ WEREWOLF: 1, CULT_LEADER: 1, VILLAGER: 5 });
    const cult = game.id('CULT_LEADER');
    const [victim, recruit, observer] = game.ids('VILLAGER') as [string, string, string];
    use(game, cult, 'RECRUIT', { targetId: recruit }).night(victim);
    game.startVoting().voteAll(() => recruit).night(cult);
    expect(game.player(recruit)).toMatchObject({ status: 'DEAD', inCult: true });
    expect(game.player(observer).inCult).toBe(false);
    expect(game.state.victory).toBeNull();
  });

  it('resolves a confirmed recruitment before the leader dies and keeps the recruit uninformed', () => {
    const game = new Game({ WEREWOLF: 1, CULT_LEADER: 1, VILLAGER: 5 });
    const cult = game.id('CULT_LEADER');
    const recruit = game.id('VILLAGER');
    use(game, cult, 'RECRUIT', { targetId: recruit }).night(cult);
    expect(game.player(cult).status).toBe('DEAD');
    expect(game.player(recruit).inCult).toBe(true);
    expect(game.view(recruit).privateResults).toEqual([]);
    expect(game.state.victory).toBeNull();
  });

  it('copies a wolf executed by day and gains pack access on the next night', () => {
    const game = new Game({ WEREWOLF: 2, DOPPELGANGER: 1, VILLAGER: 6 });
    const copy = game.id('DOPPELGANGER');
    const [target, wolf] = game.ids('WEREWOLF') as [string, string];
    game.rejects({ actorId: copy, type: 'USE_ABILITY', stepId: 'CHOOSE_COPY', input: { targetId: copy } }, 'INVALID_TARGET');
    use(game, copy, 'CHOOSE_COPY', { targetId: target }).night(game.id('VILLAGER'));
    expect(game.view(copy).self.role).toBe('DOPPELGANGER');
    game.startVoting().voteAll(() => target);
    expect(game.player(copy)).toMatchObject({ baseRole: 'DOPPELGANGER', effectiveRole: 'WEREWOLF' });
    expect(game.view(copy)).toMatchObject({ self: { role: 'WEREWOLF', faction: 'WEREWOLF' }, wolfTeammates: [wolf] });
    expect(game.view(copy).privateResults).toMatchObject([{ type: 'ROLE_NOTICE', round: 2 }]);
    expect(game.view(wolf).privateResults).toEqual([]);
    expect(game.steps(copy)).toMatchObject([{ kind: 'WOLF_TARGET' }]);
    expect(game.state.night!.noise.filter(({ playerId }) => playerId === copy)).toHaveLength(1);
  });

  it('keeps wolf teammates hidden until the next night after a night copy', () => {
    const game = new Game({ WEREWOLF: 2, DOPPELGANGER: 1, WITCH: 1, VILLAGER: 6 });
    const [target, wolf] = game.ids('WEREWOLF') as [string, string];
    const copy = game.id('DOPPELGANGER');
    const witch = game.id('WITCH');
    use(game, copy, 'CHOOSE_COPY', { targetId: target }).chooseBite(game.id('VILLAGER'));
    use(game, witch, 'POTIONS', { poisonTargetId: target }).solveNoise();
    expect(game.view(copy).self.role).toBe('WEREWOLF');
    expect(game.view(copy)).not.toHaveProperty('wolfTeammates');
    expect(game.view(wolf).wolfTeammates).toEqual([]);
    game.startVoting().voteAll(() => null);
    expect(game.view(copy).wolfTeammates).toEqual([wolf]);
    expect(game.view(wolf).wolfTeammates).toEqual([copy]);
  });

  it('learns a copied Seer after the night death and can inspect on the next night', () => {
    const game = new Game({ WEREWOLF: 1, DOPPELGANGER: 1, SEER: 1, VILLAGER: 5 });
    const copy = game.id('DOPPELGANGER');
    const target = game.id('SEER');
    const wolf = game.id('WEREWOLF');
    use(game, copy, 'CHOOSE_COPY', { targetId: target }).night(target);
    expect(game.view(copy)).toMatchObject({ self: { role: 'SEER', faction: 'VILLAGE' }, privateResults: [{ type: 'ROLE_NOTICE', round: 1 }] });
    expect(game.state.night!.noise.filter(({ playerId }) => playerId === copy)).toHaveLength(1);
    game.startVoting().voteAll(() => null);
    expect(game.steps(copy)).toMatchObject([{ kind: 'SEER' }]);
    use(game, copy, 'INSPECT', { targetId: wolf }).night(game.id('VILLAGER'));
    expect(game.view(copy).privateResults[1]).toEqual({ type: 'SEER_RESULT', round: 2, targetId: wolf, result: 'WEREWOLF' });
  });

  it('resets a copied Witch’s spent uses', () => {
    const game = new Game({ WEREWOLF: 1, DOPPELGANGER: 1, WITCH: 1, VILLAGER: 6 });
    const copy = game.id('DOPPELGANGER');
    const witch = game.id('WITCH');
    use(game, copy, 'CHOOSE_COPY', { targetId: witch }).chooseBite(witch);
    use(game, witch, 'POTIONS', { poisonTargetId: game.id('VILLAGER') }).solveNoise();
    expect(game.player(witch).roleState.usesRemaining.poison).toBe(0);
    expect(game.player(copy).roleState.usesRemaining).toEqual({ heal: 1, poison: 1 });
  });

  it('runs Drunk as an effective wolf and never shows the base role in its own view', () => {
    const game = new Game({ WEREWOLF: 1, DRUNK: 1, VILLAGER: 4 }, { drunkPool: ['WEREWOLF'] });
    const drunk = game.id('DRUNK');
    const wolf = game.id('WEREWOLF');
    expect(JSON.stringify(game.view(drunk))).not.toContain('DRUNK');
    expect(game.view(drunk).wolfTeammates).toEqual([wolf]);
    expect(game.steps(drunk)).toMatchObject([{ kind: 'WOLF_TARGET' }]);
    game.night(game.id('VILLAGER')).startVoting().voteAll(() => game.id('VILLAGER'));
    expect(game.state.phase).toBe('GAME_END');
    expect(JSON.stringify(viewFor(game.state, drunk))).not.toContain('DRUNK');
  });
});
