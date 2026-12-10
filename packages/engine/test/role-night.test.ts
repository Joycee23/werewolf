import { describe, expect, it } from 'vitest';
import { viewFor } from '@masoi/engine';
import type { AbilityInput, GameSettings, RoleCounts } from '@masoi/shared';
import { Game } from './game.js';

function use(game: Game, actorId: string, stepId: string, input: AbilityInput) {
  return game.act({ actorId, type: 'USE_ABILITY', stepId, input });
}

function choosePackPlan(game: Game, targetId: string, extraTargetIds: string[], sacrificeCub = false) {
  for (const { playerId } of game.state.night!.pack.selections) {
    game.act({ actorId: playerId, type: 'WOLF_PICK', targetId, extraTargetIds, sacrificeCub })
      .act({ actorId: playerId, type: 'WOLF_CONFIRM' });
  }
  return game;
}

function seatedGame(counts: Partial<RoleCounts>, options: Partial<GameSettings>, matches: (game: Game) => boolean) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const game = new Game(counts, options, `ghế-${attempt}`);
    if (matches(game)) return game;
  }
  throw new Error('Could not find the required seat order');
}

function neighbour(game: Game, playerId: string, direction: -1 | 1) {
  const { players } = game.state;
  return players[(game.player(playerId).seat + players.length + direction) % players.length]!;
}

function deaths(game: Game) {
  return game.state.resolution!.deaths.map(({ victim, cause }) => [victim, cause]);
}

describe('Tough Guy and Cursed', () => {
  it('delays an unblocked bite of Tough Guy until the next night and ignores protection then', () => {
    const game = new Game({ WEREWOLF: 1, TOUGH_GUY: 1, BODYGUARD: 1, WITCH: 1, VILLAGER: 4 }, { bodyguardScope: 'ALL_ROLES' });
    const tough = game.id('TOUGH_GUY');
    const witch = game.id('WITCH');
    game.night(tough);
    expect(game.player(tough)).toMatchObject({ status: 'ALIVE', doomed: true });
    expect(game.view(tough).privateResults).toMatchObject([{ type: 'ROLE_NOTICE', round: 1 }]);
    expect(game.view(witch).privateResults).toEqual([]);
    game.startVoting().voteAll(() => null);
    expect(game.state.night!.noise.filter(({ playerId }) => playerId === tough)).toHaveLength(1);
    use(game, game.id('BODYGUARD'), 'PROTECT', { targetId: tough }).chooseBite(tough);
    use(game, witch, 'POTIONS', { heal: { targetId: tough } }).solveNoise();
    expect(deaths(game)).toEqual([[tough, 'TOUGH_GUY']]);
    expect(game.checks()).toEqual(['A', 'B', 'A']);
  });

  it.each(['WEREWOLF_ONLY', 'ALL_ROLES'] as const)('blocks a bite of Tough Guy with %s Bodyguard', (bodyguardScope) => {
    const game = new Game({ WEREWOLF: 1, TOUGH_GUY: 1, BODYGUARD: 1, VILLAGER: 4 }, { bodyguardScope });
    const tough = game.id('TOUGH_GUY');
    use(game, game.id('BODYGUARD'), 'PROTECT', { targetId: tough }).night(tough);
    expect(game.player(tough)).toMatchObject({ status: 'ALIVE', doomed: false });
    game.startVoting().voteAll(() => null).night(game.id('VILLAGER'));
    expect(game.player(tough).status).toBe('ALIVE');
  });

  it('kills Tough Guy immediately with Witch poison', () => {
    const game = new Game({ WEREWOLF: 1, TOUGH_GUY: 1, WITCH: 1, VILLAGER: 4 });
    const tough = game.id('TOUGH_GUY');
    const victim = game.id('VILLAGER');
    game.chooseBite(victim);
    use(game, game.id('WITCH'), 'POTIONS', { poisonTargetId: tough }).solveNoise();
    expect(deaths(game)).toEqual([[victim, 'WOLF'], [tough, 'POISON']]);
    expect(game.player(tough).doomed).toBe(false);
  });

  it('tells Cursed privately at dawn and changes pack membership and Seer results next night', () => {
    const game = new Game({ WEREWOLF: 1, CURSED: 1, SEER: 1, VILLAGER: 5 });
    const cursed = game.id('CURSED');
    const seer = game.id('SEER');
    const wolf = game.id('WEREWOLF');
    use(game, seer, 'INSPECT', { targetId: cursed }).night(cursed);
    expect(game.player(cursed)).toMatchObject({ status: 'ALIVE', currentFaction: 'VILLAGE', roleState: { flags: { convertPending: true } } });
    expect(game.view(seer).privateResults).toEqual([{ type: 'SEER_RESULT', round: 1, targetId: cursed, result: 'NEITHER' }]);
    expect(game.view(cursed).privateResults).toMatchObject([{ type: 'ROLE_NOTICE', round: 1 }]);
    expect(game.view(wolf).wolfTeammates).toEqual([]);
    game.startVoting().voteAll(() => null);
    expect(game.view(cursed)).toMatchObject({ self: { role: 'CURSED', faction: 'WEREWOLF' }, wolfTeammates: [wolf] });
    expect(game.steps(cursed)).toMatchObject([{ kind: 'WOLF_TARGET' }]);
    use(game, seer, 'INSPECT', { targetId: cursed }).night(game.id('VILLAGER'));
    expect(game.view(seer).privateResults[1]).toEqual({ type: 'SEER_RESULT', round: 2, targetId: cursed, result: 'WEREWOLF' });
  });

  it.each(['protection', 'heal'] as const)('stops Cursed conversion with %s', (blocker) => {
    const game = new Game({ WEREWOLF: 1, CURSED: 1, BODYGUARD: 1, WITCH: 1, VILLAGER: 3 });
    const cursed = game.id('CURSED');
    game.chooseBite(cursed);
    if (blocker === 'protection') use(game, game.id('BODYGUARD'), 'PROTECT', { targetId: cursed });
    else use(game, game.id('WITCH'), 'POTIONS', { heal: { targetId: cursed } });
    game.skipAbilities().solveNoise().startVoting().voteAll(() => null);
    expect(game.view(cursed).self).toMatchObject({ role: 'CURSED', faction: 'VILLAGE' });
    expect(game.view(cursed).privateResults).toEqual([]);
    expect(game.steps(cursed)).toEqual([]);
  });
});

describe('Wolf Cub and Big Bad Wolf', () => {
  it('opens a one-night Cub bonus on ordinary death and lets a known Witch heal one extra victim', () => {
    const game = new Game({ WEREWOLF: 1, WOLF_CUB: 1, WITCH: 1, VILLAGER: 8 });
    const wolf = game.id('WEREWOLF');
    const cub = game.id('WOLF_CUB');
    const witch = game.id('WITCH');
    const [primary, extraOne, extraTwo] = game.ids('VILLAGER');
    expect(game.steps(wolf)[0]).not.toHaveProperty('options');
    game.expires().startVoting().voteAll(() => cub);
    expect(game.steps(wolf)).toMatchObject([{ kind: 'WOLF_TARGET', options: { extraTargetLimit: 2, canSacrificeCub: false } }]);
    game.rejects({ actorId: wolf, type: 'WOLF_PICK', targetId: primary!, extraTargetIds: [extraOne!, extraOne!] }, 'INVALID_TARGET');
    choosePackPlan(game, primary!, [extraOne!, extraTwo!]);
    expect(game.steps(witch)).toMatchObject([{ kind: 'WITCH', wolfTargets: [primary, extraOne, extraTwo] }]);
    use(game, witch, 'POTIONS', { heal: { targetId: extraOne! } }).solveNoise();
    expect(deaths(game)).toEqual([[primary, 'WOLF'], [extraTwo, 'WOLF']]);
    expect(game.player(extraOne!).status).toBe('ALIVE');
    game.startVoting().voteAll(() => null);
    expect(game.steps(wolf)[0]).not.toHaveProperty('options');
  });

  it('allows explicit same-night sacrifice by the pack and a blind heal only on the primary target', () => {
    const game = new Game({ WEREWOLF: 1, WOLF_CUB: 1, WITCH: 1, BODYGUARD: 1, VILLAGER: 7 }, {
      wolfCubMode: 'SAME_NIGHT_SACRIFICE', witchKnowsVictim: false, bodyguardScope: 'ALL_ROLES',
    });
    const wolf = game.id('WEREWOLF');
    const cub = game.id('WOLF_CUB');
    const witch = game.id('WITCH');
    const [primary, extraOne, extraTwo] = game.ids('VILLAGER');
    expect(game.steps(wolf)).toMatchObject([{ options: { extraTargetLimit: 2, canSacrificeCub: true } }]);
    game.rejects({ actorId: wolf, type: 'WOLF_PICK', targetId: cub }, 'INVALID_TARGET')
      .rejects({ actorId: wolf, type: 'WOLF_PICK', targetId: primary!, extraTargetIds: [extraOne!, extraTwo!] }, 'INVALID_TARGET');
    choosePackPlan(game, primary!, [extraOne!, extraTwo!], true);
    expect(game.steps(witch)[0]).not.toHaveProperty('wolfTargets');
    use(game, game.id('BODYGUARD'), 'PROTECT', { targetId: cub });
    use(game, witch, 'POTIONS', { heal: {} }).solveNoise();
    expect(deaths(game)).toEqual([[extraOne, 'WOLF'], [extraTwo, 'WOLF'], [cub, 'WOLF']]);
    expect(game.player(primary!).status).toBe('ALIVE');
    expect(game.player(witch).roleState.usesRemaining.heal).toBe(0);
    game.startVoting().voteAll(() => null);
    expect(game.steps(wolf)[0]).not.toHaveProperty('options');
  });

  it('applies protection, conversion and immunity to bonus wolf attacks', () => {
    const game = new Game({ WEREWOLF: 1, WOLF_CUB: 1, CURSED: 1, VAMPIRE: 1, BODYGUARD: 1, VILLAGER: 5 }, {
      wolfCubMode: 'SAME_NIGHT_SACRIFICE',
    });
    const primary = game.id('VILLAGER');
    const cursed = game.id('CURSED');
    const vampire = game.id('VAMPIRE');
    const cub = game.id('WOLF_CUB');
    use(game, game.id('BODYGUARD'), 'PROTECT', { targetId: primary });
    choosePackPlan(game, primary, [cursed, vampire], true).skipAbilities().solveNoise();
    expect(deaths(game)).toEqual([[cub, 'WOLF']]);
    expect(game.player(cursed)).toMatchObject({ status: 'ALIVE', roleState: { flags: { convertPending: true } } });
    expect(game.player(vampire).status).toBe('ALIVE');
    expect(game.player(primary).status).toBe('ALIVE');
  });

  it('does not activate the sacrifice variant after an ordinary Cub death', () => {
    const game = new Game({ WEREWOLF: 1, WOLF_CUB: 1, VILLAGER: 5 }, { wolfCubMode: 'SAME_NIGHT_SACRIFICE' });
    const wolf = game.id('WEREWOLF');
    const cub = game.id('WOLF_CUB');
    game.expires().startVoting().voteAll(() => cub);
    expect(game.steps(wolf)[0]).not.toHaveProperty('options');
  });

  it('requires a matching bonus plan while accepting extra targets in either order', () => {
    const game = new Game({ WEREWOLF: 1, WOLF_CUB: 1, WITCH: 1, VILLAGER: 7 }, { wolfCubMode: 'SAME_NIGHT_SACRIFICE' });
    const wolf = game.id('WEREWOLF');
    const cub = game.id('WOLF_CUB');
    const witch = game.id('WITCH');
    const [primary, one, two] = game.ids('VILLAGER') as [string, string, string];
    game.act({ actorId: wolf, type: 'WOLF_PICK', targetId: primary, extraTargetIds: [one, two], sacrificeCub: true })
      .act({ actorId: wolf, type: 'WOLF_CONFIRM' })
      .act({ actorId: cub, type: 'WOLF_PICK', targetId: primary })
      .act({ actorId: cub, type: 'WOLF_CONFIRM' });
    expect(game.steps(witch)).toMatchObject([{ kind: 'WAITING' }]);
    game.act({ actorId: cub, type: 'WOLF_PICK', targetId: primary, extraTargetIds: [two, one], sacrificeCub: true })
      .act({ actorId: cub, type: 'WOLF_CONFIRM' });
    expect(game.steps(witch)).toMatchObject([{ kind: 'WITCH', wolfTargets: [primary, one, two] }]);
  });

  it('keeps the Big Bad Wolf identity private and waits for its direction before exposing Witch targets', () => {
    const counts = { WEREWOLF: 1, BIG_BAD_WOLF: 1, WITCH: 1, VILLAGER: 7 };
    const game = seatedGame(counts, {}, (g) => g.ids('VILLAGER').some((id) =>
      neighbour(g, id, -1).baseRole === 'VILLAGER' && neighbour(g, id, 1).baseRole === 'VILLAGER'));
    const primary = game.ids('VILLAGER').find((id) =>
      neighbour(game, id, -1).baseRole === 'VILLAGER' && neighbour(game, id, 1).baseRole === 'VILLAGER')!;
    const left = neighbour(game, primary, -1).id;
    const right = neighbour(game, primary, 1).id;
    const wolf = game.id('WEREWOLF');
    const big = game.id('BIG_BAD_WOLF');
    const witch = game.id('WITCH');
    expect(game.view(wolf).wolfTeammates).toEqual([big]);
    expect(JSON.stringify(game.view(wolf))).not.toMatch(/BIG_BAD_WOLF|Sói Trùm|WOLF_SIDE/);
    expect(viewFor(game.state, 'HOST')).not.toHaveProperty('privateResults');
    expect(game.view(big).privateResults).toEqual([{ type: 'ROLE_NOTICE', round: 1, message: 'Bạn là Sói Trùm.' }]);
    expect(game.steps(big)).toMatchObject([{ kind: 'WOLF_TARGET' }, { kind: 'WAITING', waitingFor: 'WOLF_PRIMARY' }]);
    game.chooseBite(primary);
    expect(game.steps(witch)).toMatchObject([{ kind: 'WAITING' }]);
    expect(game.steps(big)).toMatchObject([{ kind: 'DONE' }, { kind: 'BIG_BAD_WOLF', directions: { LEFT: left, RIGHT: right } }]);
    game.rejects({ actorId: big, type: 'SKIP_ABILITY', stepId: 'WOLF_SIDE' }, 'REQUIRED_ACTION');
    use(game, big, 'WOLF_SIDE', { direction: 'LEFT' });
    expect(game.steps(witch)).toMatchObject([{ kind: 'WITCH', wolfTargets: [primary, left] }]);
    game.skipAbilities().solveNoise().startVoting().voteAll(() => big);
    game.night(game.id('VILLAGER'));
    expect(deaths(game)).toHaveLength(1);
    expect(game.player(big).privateResults).toHaveLength(1);
  });

  it.each([false, true])('does not jump over removed neighbours (both removed: %s)', (both) => {
    const game = seatedGame({ WEREWOLF: 1, BIG_BAD_WOLF: 1, WITCH: 1, VILLAGER: 9 }, {}, (g) =>
      g.ids('VILLAGER').some((id) => [-1, 1].every((side) => neighbour(g, id, side as -1 | 1).baseRole === 'VILLAGER')));
    const primary = game.ids('VILLAGER').find((id) =>
      neighbour(game, id, -1).baseRole === 'VILLAGER' && neighbour(game, id, 1).baseRole === 'VILLAGER')!;
    const left = neighbour(game, primary, -1).id;
    const right = neighbour(game, primary, 1).id;
    const big = game.id('BIG_BAD_WOLF');
    const witch = game.id('WITCH');
    game.chooseBite(primary).remove(left);
    if (both) game.remove(right);
    expect(game.steps(big)).toMatchObject([{ kind: 'DONE' }, { kind: 'DONE' }]);
    expect(game.steps(witch)).toMatchObject([{ kind: 'WITCH', wolfTargets: both ? [primary] : [primary, right] }]);
    game.skipAbilities().solveNoise();
    expect(deaths(game)).toEqual(both ? [[primary, 'WOLF']] : [[primary, 'WOLF'], [right, 'WOLF']]);
  });

  it('does not jump over a dead neighbour on the next night', () => {
    const game = seatedGame({ WEREWOLF: 1, BIG_BAD_WOLF: 1, WITCH: 1, VILLAGER: 9 }, {}, (g) =>
      g.ids('VILLAGER').some((id) => neighbour(g, id, -1).baseRole === 'VILLAGER' && neighbour(g, id, 1).baseRole === 'VILLAGER'));
    const primary = game.ids('VILLAGER').find((id) =>
      neighbour(game, id, -1).baseRole === 'VILLAGER' && neighbour(game, id, 1).baseRole === 'VILLAGER')!;
    const left = neighbour(game, primary, -1).id;
    const right = neighbour(game, primary, 1).id;
    game.expires().startVoting().voteAll(() => left).chooseBite(primary);
    expect(game.steps(game.id('WITCH'))).toMatchObject([{ kind: 'WITCH', wolfTargets: [primary, right] }]);
    game.skipAbilities().solveNoise();
    expect(deaths(game)).toEqual([[primary, 'WOLF'], [right, 'WOLF']]);
  });

  it('reopens the Big Bad Wolf direction when the original primary target is removed', () => {
    const eligible = (game: Game) => game.ids('VILLAGER').filter((id) =>
      neighbour(game, id, -1).baseRole === 'VILLAGER' && neighbour(game, id, 1).baseRole === 'VILLAGER');
    const nextPrimary = (game: Game, primary: string) => eligible(game).find((id) =>
      id !== primary && neighbour(game, id, -1).id !== primary && neighbour(game, id, 1).id !== primary);
    const game = seatedGame({ WEREWOLF: 1, BIG_BAD_WOLF: 1, WITCH: 1, VILLAGER: 10 }, {}, (g) =>
      eligible(g).some((id) => nextPrimary(g, id)));
    const primary = eligible(game).find((id) => nextPrimary(game, id))!;
    const replacement = nextPrimary(game, primary)!;
    const big = game.id('BIG_BAD_WOLF');
    const witch = game.id('WITCH');
    game.chooseBite(primary);
    use(game, big, 'WOLF_SIDE', { direction: 'LEFT' }).remove(primary).chooseBite(replacement);
    expect(game.steps(witch)).toMatchObject([{ kind: 'WAITING' }]);
    use(game, big, 'WOLF_SIDE', { direction: 'RIGHT' });
    const right = neighbour(game, replacement, 1).id;
    expect(game.steps(witch)).toMatchObject([{ kind: 'WITCH', wolfTargets: [replacement, right] }]);
    game.skipAbilities().solveNoise();
    expect(deaths(game)).toEqual([[replacement, 'WOLF'], [right, 'WOLF']]);
  });

  it('spends a blind heal without a bite', () => {
    const game = new Game({ WEREWOLF: 1, WITCH: 1, VILLAGER: 4 }, { witchKnowsVictim: false });
    const witch = game.id('WITCH');
    game.remove(game.id('WEREWOLF'));
    expect(game.steps(witch)[0]).not.toHaveProperty('wolfTargets');
    use(game, witch, 'POTIONS', { heal: {} }).solveNoise();
    expect(game.player(witch).roleState.usesRemaining.heal).toBe(0);
    expect(deaths(game)).toEqual([]);
  });
});

describe('Vampire and Wolf Seer', () => {
  it.each([['SEER', 'INSPECT'], ['WOLF_SEER', 'FIND_SEER']] as const)('%s cannot inspect themself', (role, stepId) => {
    const game = new Game({ WEREWOLF: 1, WOLF_SEER: 1, SEER: 1, VILLAGER: 4 });
    const actorId = game.id(role);
    const step = game.steps(actorId).find(({ id }) => id === stepId);
    expect(step).toMatchObject({ kind: role, targets: game.ids().filter((id) => id !== actorId) });
    game.rejects({ type: 'USE_ABILITY', actorId, stepId, input: { targetId: actorId } }, 'INVALID_TARGET');
  });

  it('shows Vampire to the Seer and applies wolf immunity and optional Vampire damage', () => {
    const game = new Game({ WEREWOLF: 1, VAMPIRE: 1, SEER: 1, VILLAGER: 4 });
    const vampire = game.id('VAMPIRE');
    const seer = game.id('SEER');
    const target = game.id('VILLAGER');
    game.rejects({ actorId: vampire, type: 'USE_ABILITY', stepId: 'VAMPIRE_ATTACK', input: { targetId: vampire } }, 'INVALID_TARGET');
    use(game, vampire, 'VAMPIRE_ATTACK', { targetId: target });
    use(game, seer, 'INSPECT', { targetId: vampire }).night(vampire);
    expect(deaths(game)).toEqual([[target, 'VAMPIRE']]);
    expect(game.view(seer).privateResults).toEqual([{ type: 'SEER_RESULT', round: 1, targetId: vampire, result: 'VAMPIRE' }]);
    expect(game.view(vampire).privateResults).toEqual([]);
  });

  it.each(['WEREWOLF_ONLY', 'ALL_ROLES'] as const)('uses %s protection against Vampire', (bodyguardScope) => {
    const game = new Game({ WEREWOLF: 1, VAMPIRE: 1, BODYGUARD: 1, VILLAGER: 4 }, { bodyguardScope });
    const target = game.id('VILLAGER');
    use(game, game.id('BODYGUARD'), 'PROTECT', { targetId: target });
    use(game, game.id('VAMPIRE'), 'VAMPIRE_ATTACK', { targetId: target }).night(game.id('VAMPIRE'));
    expect(game.player(target).status).toBe(bodyguardScope === 'ALL_ROLES' ? 'ALIVE' : 'DEAD');
  });

  it('targets the nearest Vampire with a clockwise tie and does so even when Hunter declines to shoot', () => {
    const game = seatedGame({ WEREWOLF: 1, HUNTER: 1, VAMPIRE: 1, DRUNK: 1, BODYGUARD: 1, VILLAGER: 4 }, {
      drunkPool: ['VAMPIRE'], bodyguardScope: 'ALL_ROLES', deathReveal: 'NO_REVEAL',
    }, (g) => [-1, 1].every((side) => neighbour(g, g.id('HUNTER'), side as -1 | 1).effectiveRole === 'VAMPIRE'));
    const hunter = game.id('HUNTER');
    const left = neighbour(game, hunter, -1).id;
    const right = neighbour(game, hunter, 1).id;
    use(game, game.id('BODYGUARD'), 'PROTECT', { targetId: right }).night(hunter);
    expect(game.state.phase).toBe('NIGHT_DEATH_TRIGGERS');
    expect(game.checks()).toEqual([]);
    game.act({ actorId: hunter, type: 'HUNTER_SHOT', targetId: null });
    expect(deaths(game)).toEqual([[hunter, 'WOLF'], [right, 'HUNTER_VAMPIRE']]);
    expect(game.player(left).status).toBe('ALIVE');
    expect(game.checks()).toEqual(['A']);
  });

  it('preserves the automatic Vampire death if host removal cancels the Hunter shot', () => {
    const game = new Game({ WEREWOLF: 1, HUNTER: 1, VAMPIRE: 1, VILLAGER: 4 }, { ruleMode: 'V30' });
    const hunter = game.id('HUNTER');
    const vampire = game.id('VAMPIRE');
    game.night(hunter).remove(hunter);
    expect(game.state.reports[0]!.deaths).toEqual([{ playerId: vampire, revealedRole: 'VAMPIRE' }]);
    expect(game.checks()).toEqual(['A']);
  });

  it('awards Vampire victory after the last Village and wolf players are gone', () => {
    const game = new Game({ WEREWOLF: 1, VAMPIRE: 1, TANNER: 1, VILLAGER: 1 });
    const vampire = game.id('VAMPIRE');
    use(game, vampire, 'VAMPIRE_ATTACK', { targetId: game.id('WEREWOLF') }).night(game.id('VILLAGER'));
    expect(game.state.victory).toEqual({ checkpoint: 'A', winners: [{ kind: 'VAMPIRE', playerIds: [vampire] }] });
  });

  it.each(['SEER', 'VILLAGER'] as const)('lets Wolf Seer inspect %s while contributing to pack agreement', (role) => {
    const game = new Game({ WEREWOLF: 1, WOLF_SEER: 1, SEER: 1, VILLAGER: 5 });
    const scout = game.id('WOLF_SEER');
    const target = game.id(role);
    const wolf = game.id('WEREWOLF');
    const victim = game.ids('VILLAGER').find((id) => id !== target)!;
    expect(game.steps(scout)).toMatchObject([{ kind: 'WOLF_TARGET' }, { kind: 'WOLF_SEER' }]);
    expect(game.state.night!.noise.filter(({ playerId }) => playerId === scout)).toHaveLength(1);
    use(game, scout, 'FIND_SEER', { targetId: target }).night(victim);
    expect(game.view(scout).privateResults).toEqual([{
      type: 'WOLF_SEER_RESULT', round: 1, targetId: target, result: role === 'SEER' ? 'SEER' : 'NOT_SEER',
    }]);
    expect(game.view(target).privateResults).toEqual([]);
    expect(game.view(wolf).privateResults).toEqual([]);
  });
});
