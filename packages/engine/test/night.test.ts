import { describe, expect, it } from 'vitest';
import { pendingDeadline, viewFor } from '@masoi/engine';
import type { GameSettings } from '@masoi/shared';
import { Game } from './game.js';

describe('pack consensus and night coordination', () => {
  it('makes Seer and Bodyguard concurrent while Witch waits for confirmed wolf consensus', () => {
    const game = new Game({ WEREWOLF: 2, WITCH: 1, BODYGUARD: 1, SEER: 1, VILLAGER: 3 }, { ruleMode: 'V30' });
    const [first, second] = game.ids('WEREWOLF') as [string, string];
    const witch = game.id('WITCH');
    const guard = game.id('BODYGUARD');
    const seer = game.id('SEER');
    expect(game.steps(seer)).toMatchObject([{ kind: 'SEER' }]);
    expect(game.steps(guard)).toMatchObject([{ kind: 'BODYGUARD' }]);
    expect(game.steps(witch)).toEqual([{
      id: 'POTIONS', kind: 'WAITING', waitingFor: 'WOLF_TARGET', message: 'Đang chờ bầy Sói chốt mục tiêu.',
    }]);
    game.rejects({ actorId: witch, type: 'SKIP_ABILITY', stepId: 'POTIONS' }, 'DEPENDENCY_PENDING')
      .rejects({ actorId: first, type: 'WOLF_PICK', targetId: second }, 'INVALID_TARGET')
      .rejects({ actorId: first, type: 'WOLF_CONFIRM' }, 'INVALID_TARGET')
      .act({ actorId: seer, type: 'USE_ABILITY', stepId: 'INSPECT', input: { targetId: first } })
      .act({ actorId: guard, type: 'USE_ABILITY', stepId: 'PROTECT', input: { targetId: guard } })
      .act({ actorId: first, type: 'WOLF_PICK', targetId: guard })
      .act({ actorId: first, type: 'WOLF_CONFIRM' })
      .act({ actorId: second, type: 'WOLF_PICK', targetId: seer })
      .act({ actorId: second, type: 'WOLF_CONFIRM' })
      .solveNoise();
    expect(game.state.phase).toBe('NIGHT');
    expect(game.steps(witch)[0]?.kind).toBe('WAITING');
    game.act({ actorId: second, type: 'WOLF_PICK', targetId: guard });
    expect(game.steps(witch)[0]?.kind).toBe('WAITING');
    game.act({ actorId: second, type: 'WOLF_CONFIRM' });
    expect(game.steps(witch)).toMatchObject([{ kind: 'WITCH', wolfTargets: [guard] }]);
    game.act({ actorId: witch, type: 'SKIP_ABILITY', stepId: 'POTIONS' });
    expect(game.state.phase).toBe('DAY_DISCUSSION');
    expect(game.player(guard).status).toBe('ALIVE');
    expect(game.view(seer).privateResults).toEqual([{ type: 'SEER_RESULT', round: 1, targetId: first, result: 'WEREWOLF' }]);
    expect(game.view(guard).privateResults).toEqual([]);
  });

  it('resolves a wolf plurality, unfinished noise and optional abilities at the V31 deadline', () => {
    const game = new Game({ WEREWOLF: 3, SEER: 1, WITCH: 1, VILLAGER: 5 });
    const [first, second, third] = game.ids('WEREWOLF') as [string, string, string];
    const target = game.id('VILLAGER');
    game.act({ actorId: first, type: 'WOLF_PICK', targetId: target })
      .act({ actorId: second, type: 'WOLF_PICK', targetId: target })
      .act({ actorId: third, type: 'WOLF_PICK', targetId: game.id('SEER') });
    expect(pendingDeadline(game.state)).toBe(90_000);
    game.expires();
    expect(game.state.night!.noise.every(({ completed }) => completed)).toBe(true);
    expect(game.state.night!.abilities.every(({ status }) => status === 'SKIPPED')).toBe(true);
    expect(game.player(target).status).toBe('DEAD');
    expect(game.state.phase).toBe('DAY_DISCUSSION');
  });

  it.each([true, false])('makes no bite for tied (%s) or absent wolf picks at timeout', (tied) => {
    const game = new Game({ WEREWOLF: 2, VILLAGER: 4 });
    const [first, second] = game.ids('WEREWOLF') as [string, string];
    const [one, two] = game.ids('VILLAGER') as [string, string];
    if (tied) {
      game.act({ actorId: first, type: 'WOLF_PICK', targetId: one })
        .act({ actorId: second, type: 'WOLF_PICK', targetId: two });
    }
    game.expires();
    expect(game.state.reports[0]!.deaths).toEqual([]);
    expect(game.ids()).toHaveLength(6);
  });

  it('recomputes consensus after removing a blocking wolf in untimed mode', () => {
    const game = new Game({ WEREWOLF: 2, WITCH: 1, VILLAGER: 3 }, { ruleMode: 'V30' });
    const [first, second] = game.ids('WEREWOLF') as [string, string];
    const target = game.id('VILLAGER');
    const witch = game.id('WITCH');
    game.act({ actorId: first, type: 'WOLF_PICK', targetId: target })
      .act({ actorId: first, type: 'WOLF_CONFIRM' }).solveNoise()
      .remove(second);
    expect(game.steps(witch)).toMatchObject([{ kind: 'WITCH', wolfTargets: [target] }]);
    game.act({ actorId: witch, type: 'SKIP_ABILITY', stepId: 'POTIONS' });
    expect(game.state.phase).toBe('DAY_DISCUSSION');
    expect(game.player(second)).toMatchObject({ status: 'REMOVED' });
    expect(game.player(second)).not.toHaveProperty('revealedRole');
    expect(viewFor(game.state, second)).toEqual({ kind: 'DEAD_SCREEN' });
  });

  it('reopens an invalidated bite and updates its dependent tasks after host removal', () => {
    const game = new Game({ WEREWOLF: 1, WITCH: 1, VILLAGER: 4 }, { ruleMode: 'V30' });
    const first = game.id('VILLAGER');
    const witch = game.id('WITCH');
    game.chooseBite(first).remove(first);
    expect(game.steps(witch)).toMatchObject([{ kind: 'WAITING', waitingFor: 'WOLF_TARGET' }]);
    const next = game.id('VILLAGER');
    game.chooseBite(next).skipAbilities().solveNoise();
    expect(game.player(first).status).toBe('REMOVED');
    expect(game.player(next).status).toBe('DEAD');
    expect(game.state.reports[0]!.deaths).toEqual([{ playerId: next, revealedRole: 'VILLAGER' }]);
  });
});

describe('protection and potions', () => {
  it('allows self-protection, rejects immediate repeats and resets after a skipped night', () => {
    const game = new Game({ WEREWOLF: 1, BODYGUARD: 1, VILLAGER: 4 });
    const guard = game.id('BODYGUARD');
    expect(game.steps(guard)).toMatchObject([{ kind: 'BODYGUARD', targets: expect.arrayContaining([guard]) }]);
    const protect = { actorId: guard, type: 'USE_ABILITY', stepId: 'PROTECT', input: { targetId: guard } } as const;
    game.act(protect).night(guard);
    expect(game.player(guard).status).toBe('ALIVE');
    game.startVoting().voteAll(() => null)
      .rejects(protect, 'INVALID_TARGET').night(game.id('VILLAGER'))
      .startVoting().voteAll(() => null);
    expect(game.state.round).toBe(3);
    game.act(protect).night(guard);
    expect(game.player(guard).status).toBe('ALIVE');
  });

  it.each(['WEREWOLF_ONLY', 'ALL_ROLES'] as const)('applies %s to poison while wolf attack is processed first', (scope) => {
    const game = new Game({ WEREWOLF: 1, BODYGUARD: 1, WITCH: 1, VILLAGER: 3 }, { bodyguardScope: scope });
    const [bite, poison] = game.ids('VILLAGER') as [string, string];
    game.chooseBite(bite)
      .act({ actorId: game.id('BODYGUARD'), type: 'USE_ABILITY', stepId: 'PROTECT', input: { targetId: poison } })
      .act({ actorId: game.id('WITCH'), type: 'USE_ABILITY', stepId: 'POTIONS', input: { poisonTargetId: poison } })
      .solveNoise();
    const attacks = game.state.log.filter(({ entry }) => entry.type === 'ATTACK').map(({ entry }) => entry.attack);
    expect(attacks).toMatchObject([{ cause: 'WOLF', victim: bite }, { cause: 'POISON', victim: poison }]);
    expect(game.player(bite).status).toBe('DEAD');
    expect(game.player(poison).status).toBe(scope === 'ALL_ROLES' ? 'ALIVE' : 'DEAD');
  });

  it('rejects incompatible potion targets without spending either use', () => {
    const game = new Game({ WEREWOLF: 1, WITCH: 1, VILLAGER: 4 });
    const witch = game.id('WITCH');
    const target = game.id('VILLAGER');
    const wolf = game.id('WEREWOLF');
    game.chooseBite(target);
    game.rejects({ actorId: witch, type: 'USE_ABILITY', stepId: 'POTIONS', input: {
      heal: { targetId: target }, poisonTargetId: target,
    } }, 'INVALID_TARGET')
      .rejects({ actorId: witch, type: 'USE_ABILITY', stepId: 'POTIONS', input: {
        heal: { targetId: target }, poisonTargetId: witch,
      } }, 'INVALID_TARGET')
      .rejects({ actorId: witch, type: 'USE_ABILITY', stepId: 'POTIONS', input: {
        heal: { targetId: witch },
      } }, 'INVALID_TARGET');
    game.rejects({ actorId: wolf, type: 'WOLF_PICK', targetId: witch }, 'ALREADY_COMPLETED');
    expect(game.player(witch).roleState.usesRemaining).toEqual({ heal: 1, poison: 1 });
  });

  it('uses both potions the same night, including self-heal', () => {
    const game = new Game({ WEREWOLF: 1, WITCH: 1, VILLAGER: 4 });
    const witch = game.id('WITCH');
    const poison = game.id('VILLAGER');
    game.chooseBite(witch);
    const use = { actorId: witch, type: 'USE_ABILITY', stepId: 'POTIONS', input: {
      heal: { targetId: witch }, poisonTargetId: poison,
    } } as const;
    game.act(use).rejects(use, 'ALREADY_COMPLETED').solveNoise();
    expect(game.player(witch).status).toBe('ALIVE');
    expect(game.player(poison).status).toBe('DEAD');
    expect(game.player(witch).roleState.usesRemaining).toEqual({ heal: 0, poison: 0 });
    game.startVoting().voteAll(() => null);
    expect(game.steps(witch)).toEqual([]);
    expect(game.state.night!.noise.filter(({ playerId }) => playerId === witch)).toHaveLength(1);
  });

  it('rejects reusing a spent potion while the other remains available', () => {
    const game = new Game({ WEREWOLF: 1, WITCH: 1, VILLAGER: 4 });
    const witch = game.id('WITCH');
    const target = game.id('VILLAGER');
    const heal = { actorId: witch, type: 'USE_ABILITY', stepId: 'POTIONS', input: { heal: { targetId: target } } } as const;
    game.chooseBite(target).act(heal).solveNoise().startVoting().voteAll(() => null);
    game.chooseBite(target).rejects(heal, 'NO_USES');
    expect(game.steps(witch)).toMatchObject([{ kind: 'WITCH', healRemaining: 0, poisonRemaining: 1 }]);
  });

  it.each([true, false])('honors Witch victim visibility (%s) while permitting heal and poison together', (witchKnowsVictim) => {
    const game = new Game({ WEREWOLF: 1, WITCH: 1, VILLAGER: 4 }, { witchKnowsVictim });
    const witch = game.id('WITCH');
    const [target, poison] = game.ids('VILLAGER') as [string, string];
    game.chooseBite(target);
    const [step] = game.steps(witch);
    if (witchKnowsVictim) expect(step).toHaveProperty('wolfTargets', [target]);
    else {
      expect(step).not.toHaveProperty('wolfTargets');
      game.rejects({ actorId: witch, type: 'USE_ABILITY', stepId: 'POTIONS', input: { heal: { targetId: target } } }, 'INVALID_TARGET');
    }
    game.act({
      actorId: witch, type: 'USE_ABILITY', stepId: 'POTIONS',
      input: { heal: witchKnowsVictim ? { targetId: target } : {}, poisonTargetId: poison },
    }).solveNoise();
    expect(game.player(target).status).toBe('ALIVE');
    expect(game.player(poison).status).toBe('DEAD');
  });

  it('does not turn combined blind potion validation into a victim-identification oracle', () => {
    const game = new Game({ WEREWOLF: 1, WITCH: 1, VILLAGER: 4 }, { witchKnowsVictim: false });
    const witch = game.id('WITCH');
    const target = game.id('VILLAGER');
    game.chooseBite(target).act({
      actorId: witch, type: 'USE_ABILITY', stepId: 'POTIONS', input: { heal: {}, poisonTargetId: target },
    }).solveNoise();
    expect(game.player(target).status).toBe('ALIVE');
    expect(game.player(witch).roleState.usesRemaining).toEqual({ heal: 0, poison: 0 });
  });

  it('never applies Bodyguard protection to daytime execution', () => {
    const options: Partial<GameSettings> = { bodyguardScope: 'ALL_ROLES' };
    const game = new Game({ WEREWOLF: 1, BODYGUARD: 1, VILLAGER: 4 }, options);
    const target = game.id('VILLAGER');
    game.act({ actorId: game.id('BODYGUARD'), type: 'USE_ABILITY', stepId: 'PROTECT', input: { targetId: target } })
      .night(target).startVoting().voteAll(() => target);
    expect(game.player(target).status).toBe('DEAD');
  });
});
