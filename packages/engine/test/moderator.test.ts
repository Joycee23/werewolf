import { describe, expect, it } from 'vitest';
import { applyCommand, pendingDeadline, tick, viewFor } from '@masoi/engine';
import type { GameSettings, NightCallRole, RoleCounts } from '@masoi/shared';
import { Game, unwrap } from './game.js';

function online(roles: Partial<RoleCounts>, settings: Partial<GameSettings> = {}, seed?: string) {
  return new Game(roles, { playMode: 'ONLINE', ...settings }, seed);
}

function call(game: Game) {
  const view = game.view(game.ids()[0]!);
  if (!view.currentCall) throw new Error('Expected a moderator call');
  return view.currentCall;
}

function callsUntilDawn(game: Game): NightCallRole[] {
  const order: NightCallRole[] = [];
  while (game.state.phase === 'NIGHT') {
    const { role } = call(game);
    if (order.at(-1) !== role) order.push(role);
    game.expires();
  }
  return order;
}

describe('online moderator night', () => {
  it('calls setup roles only on night one and follows the public order on every night', () => {
    const game = online({ CUPID: 1, TWINS: 2, DOPPELGANGER: 1, BODYGUARD: 1, SEER: 1,
      WEREWOLF: 1, WOLF_SEER: 1, WITCH: 1, VAMPIRE: 1, CULT_LEADER: 1, HUNTER: 1, TOUGH_GUY: 1, CURSED: 1 });
    const nightly = ['BODYGUARD', 'SEER', 'WEREWOLF', 'WOLF_SEER', 'WITCH', 'VAMPIRE', 'CULT_LEADER'];
    expect(callsUntilDawn(game)).toEqual(['CUPID', 'TWINS', 'DOPPELGANGER', ...nightly]);
    game.startVoting().voteAll(() => null);
    expect(game.state.round).toBe(2);
    expect(callsUntilDawn(game)).toEqual(nightly);
    expect(game.state.log.some(({ entry }) => entry.type.startsWith('NOISE'))).toBe(false);
  });

  it('shows living twins their partner starting at the Twins call', () => {
    const game = online({ CUPID: 1, TWINS: 2, WEREWOLF: 1, VILLAGER: 2 });
    const [first, second] = game.ids('TWINS');
    expect(game.view(first!).twinId).toBeUndefined();
    game.act({ type: 'SKIP_ABILITY', actorId: game.id('CUPID'), stepId: 'PAIR_LOVERS' }).expires();
    expect(call(game).role).toBe('TWINS');
    expect(game.view(first!)).toMatchObject({ twinId: second, currentTask: { kind: 'NIGHT', steps: [] } });
    game.expires();
    expect(game.view(first!)).toMatchObject({ twinId: second, currentTask: { kind: 'SLEEPING' } });
  });

  it('keeps completed calls open for the minimum and advances from a late valid command', () => {
    const game = online({ SEER: 1, WEREWOLF: 1, VILLAGER: 3 });
    const seer = game.id('SEER');
    const wolf = game.id('WEREWOLF');
    const opening = call(game);
    expect(opening.endsAt).toBe(45_000);
    expect(pendingDeadline(game.state)).toBe(6_000);
    game.act({ type: 'USE_ABILITY', actorId: seer, stepId: 'INSPECT', input: { targetId: wolf } });
    const early = unwrap(tick(game.state, { now: 5_999 })).state;
    expect(viewFor(early, wolf)).toMatchObject({ currentCall: opening });
    game.expires();
    expect(call(game)).toMatchObject({ role: 'WEREWOLF', endsAt: 51_000 });
    game.expires(); // passing the minimum does not skip an unfinished pack
    expect(pendingDeadline(game.state)).toBe(51_000);
    game.chooseBite(game.id('VILLAGER'));
    expect(game.state.phase).toBe('DAY_DISCUSSION');
    expect(game.view(seer).privateResults).toContainEqual({ type: 'SEER_RESULT', targetId: wolf, result: 'WEREWOLF', round: 1 });
  });

  it('runs dead and unassigned roles for a reproducible, bounded padded minimum', () => {
    const lengths = (seed: string) => {
      const game = online({ SEER: 1, DRUNK: 1, WEREWOLF: 1, VILLAGER: 4 }, { drunkPool: ['WITCH', 'VAMPIRE'] }, seed);
      const drunk = game.player(game.id('DRUNK'));
      const absent = drunk.effectiveRole === 'WITCH' ? 'VAMPIRE' : 'WITCH';
      const seer = game.id('SEER');
      const firstNight = callsUntilDawn(game);
      expect(firstNight).toEqual(['SEER', 'WEREWOLF', 'WITCH', 'VAMPIRE']);
      game.startVoting().voteAll(() => seer);
      expect(game.player(seer).status).toBe('DEAD');
      const durations: number[] = [];
      while (game.state.phase === 'NIGHT') {
        const publicCall = call(game);
        if (publicCall.role === 'SEER' || publicCall.role === absent) {
          const start = game.state.now;
          const deadline = pendingDeadline(game.state)!;
          expect(deadline - start).toBeGreaterThanOrEqual(6_000);
          expect(deadline - start).toBeLessThanOrEqual(10_000);
          expect(publicCall.endsAt).toBe(start + 45_000);
          expect(game.view(drunk.id).currentTask).toEqual({ kind: 'SLEEPING', caption: publicCall.caption });
          game.expires();
          expect(game.state.phase !== 'NIGHT' || call(game).role !== publicCall.role).toBe(true);
          durations.push(deadline - start);
        } else {
          game.expires();
        }
      }
      expect(durations).toHaveLength(2);
      return durations;
    };
    expect(lengths('gọi vai')).toEqual(lengths('gọi vai'));
    expect(new Set(Array.from({ length: 8 }, (_, index) => lengths('đêm ' + index)).flat()).size).toBeGreaterThan(1);
  });

  it.each([false, true])('skips optional actions and uses wolf timeout plurality (tie: %s)', (tied) => {
    const game = online({ SEER: 1, WEREWOLF: 2, WOLF_SEER: 1, WITCH: 1, VILLAGER: 5 });
    const witch = game.id('WITCH');
    const wolfSeer = game.id('WOLF_SEER');
    const [first, second] = game.ids('WEREWOLF');
    const [victim, other] = game.ids('VILLAGER');
    game.expires().expires();
    expect(game.events.some(({ entry }) => entry.type === 'ABILITY_TIMED_OUT' && entry.stepId === 'INSPECT')).toBe(true);
    expect(call(game).role).toBe('WEREWOLF');
    game.act({ type: 'WOLF_PICK', actorId: first!, targetId: victim! })
      .act({ type: 'WOLF_PICK', actorId: second!, targetId: other! });
    if (!tied) game.act({ type: 'WOLF_PICK', actorId: wolfSeer, targetId: victim! });
    game.expires().expires();
    expect(call(game).role).toBe('WOLF_SEER');
    expect(game.steps(wolfSeer)).toEqual([expect.objectContaining({ kind: 'WOLF_SEER' })]);
    game.act({ type: 'SKIP_ABILITY', actorId: wolfSeer, stepId: 'FIND_SEER' }).expires();
    expect(game.steps(witch)).toEqual([expect.objectContaining({ kind: 'WITCH', wolfTargets: tied ? [] : [victim] })]);
    game.expires().expires();
    expect(game.player(victim!).status).toBe(tied ? 'ALIVE' : 'DEAD');
    expect(game.player(other!).status).toBe('ALIVE');
  });

  it('keeps the Cub sacrifice, extras and Big Bad Wolf side in the same call before Witch', () => {
    const game = online({ BIG_BAD_WOLF: 1, WOLF_CUB: 1, WITCH: 1, VILLAGER: 8 },
      { wolfCubMode: 'SAME_NIGHT_SACRIFICE' });
    const wolf = game.id('BIG_BAD_WOLF');
    const cub = game.id('WOLF_CUB');
    const witch = game.id('WITCH');
    const seats = game.state.players;
    const neighbours = (seat: number) => [seats[(seat + seats.length - 1) % seats.length]!.id, seats[(seat + 1) % seats.length]!.id];
    const target = seats.find(({ baseRole, seat }) => baseRole === 'VILLAGER'
      && neighbours(seat).every((id) => id !== wolf && id !== cub))!;
    const [left, right] = neighbours(target.seat);
    const extraTargetIds = game.ids('VILLAGER').filter((id) => id !== target.id && id !== left && id !== right).slice(0, 2);
    for (const actorId of [wolf, cub]) {
      game.act({ type: 'WOLF_PICK', actorId, targetId: target.id, extraTargetIds, sacrificeCub: true });
      game.act({ type: 'WOLF_CONFIRM', actorId });
    }
    game.expires();
    expect(call(game).role).toBe('WEREWOLF');
    expect(game.steps(wolf)).toContainEqual(expect.objectContaining({ kind: 'BIG_BAD_WOLF', directions: { LEFT: left, RIGHT: right } }));
    game.act({ type: 'USE_ABILITY', actorId: wolf, stepId: 'WOLF_SIDE', input: { direction: 'LEFT' } });
    expect(call(game).role).toBe('WITCH');
    expect(game.steps(witch)).toEqual([expect.objectContaining({ wolfTargets: [target.id, ...extraTargetIds, left] })]);
    game.act({ type: 'SKIP_ABILITY', actorId: witch, stepId: 'POTIONS' }).expires();
    expect(game.player(cub).status).toBe('DEAD');
  });

  it('has no maximum in V30 and recomputes agreement when the host removes a wolf', () => {
    const game = online({ WEREWOLF: 2, VILLAGER: 5 }, { ruleMode: 'V30' });
    const [remaining, removed] = game.ids('WEREWOLF');
    expect(call(game)).not.toHaveProperty('endsAt');
    game.expires();
    expect(pendingDeadline(game.state)).toBeNull();
    const now = 600_000;
    game.state = unwrap(tick(game.state, { now })).state;
    expect(call(game).role).toBe('WEREWOLF');
    const targetId = game.id('VILLAGER');
    game.state = unwrap(applyCommand(game.state, { type: 'WOLF_PICK', actorId: remaining!, targetId }, { now })).state;
    game.act({ type: 'WOLF_CONFIRM', actorId: remaining! });
    game.remove(removed!);
    expect(game.state.phase).toBe('DAY_DISCUSSION');
    expect(game.player(targetId).status).toBe('DEAD');
  });

  it('keeps Witch open when the host removes the wolf target after the pack call', () => {
    const game = online({ WEREWOLF: 1, WITCH: 1, VILLAGER: 4 });
    const witch = game.id('WITCH');
    const victim = game.id('VILLAGER');
    game.chooseBite(victim).expires();
    expect(game.steps(witch)).toEqual([expect.objectContaining({ wolfTargets: [victim] })]);
    game.remove(victim);
    expect(call(game).role).toBe('WITCH');
    expect(game.steps(witch)).toEqual([expect.objectContaining({ wolfTargets: [] })]);
    game.act({ type: 'SKIP_ABILITY', actorId: witch, stepId: 'POTIONS' }).expires();
    expect(game.state.phase).toBe('DAY_DISCUSSION');
    expect(game.state.reports.at(-1)?.deaths).toEqual([]);
  });

  it('lets the Drunk use an effective role absent from the roster only when that role is called', () => {
    const game = online({ DRUNK: 1, WEREWOLF: 1, VILLAGER: 3 }, { drunkPool: ['WITCH'] });
    const drunk = game.id('DRUNK');
    const wolf = game.id('WEREWOLF');
    game.rejects({ type: 'SKIP_ABILITY', actorId: drunk, stepId: 'POTIONS' }, 'INVALID_PHASE');
    game.chooseBite(game.id('VILLAGER')).expires();
    expect(game.view(drunk).self.role).toBe('WITCH');
    expect(game.steps(drunk)[0]?.kind).toBe('WITCH');
    expect(game.view(wolf).currentTask.kind).toBe('SLEEPING');
  });

  it('opens the Doppelganger’s copied call on the following night', () => {
    const game = online({ DOPPELGANGER: 1, SEER: 1, WEREWOLF: 1, VILLAGER: 4 });
    const copy = game.id('DOPPELGANGER');
    const seer = game.id('SEER');
    game.act({ type: 'USE_ABILITY', actorId: copy, stepId: 'CHOOSE_COPY', input: { targetId: seer } }).expires();
    expect(game.view(copy).currentTask.kind).toBe('SLEEPING');
    game.act({ type: 'SKIP_ABILITY', actorId: seer, stepId: 'INSPECT' }).expires();
    game.chooseBite(seer).expires().startVoting().voteAll(() => null);
    expect(call(game).role).toBe('SEER');
    expect(game.steps(copy)[0]?.kind).toBe('SEER');
  });

  it('wakes the converted Cursed with the pack starting on the next night', () => {
    const game = online({ SEER: 1, CURSED: 1, WEREWOLF: 1, VILLAGER: 4 });
    const cursed = game.id('CURSED');
    const wolf = game.id('WEREWOLF');
    game.expires().expires();
    expect(game.view(cursed).currentTask.kind).toBe('SLEEPING');
    game.chooseBite(cursed).expires().startVoting().voteAll(() => null);
    expect(game.view(cursed)).toMatchObject({ self: { faction: 'WEREWOLF' }, currentTask: { kind: 'SLEEPING' } });
    expect(game.view(cursed).wolfTeammates).toBeUndefined();
    game.expires().expires();
    expect(call(game).role).toBe('WEREWOLF');
    expect(game.steps(cursed)[0]?.kind).toBe('WOLF_TARGET');
    expect(game.view(cursed).wolfTeammates).toEqual([wolf]);
  });

  it('isolates non-actors, rejects early actions and keeps the public call the same after submission', () => {
    const game = online({ SEER: 1, WEREWOLF: 2, VILLAGER: 4 });
    const seer = game.id('SEER');
    const wolf = game.id('WEREWOLF');
    const targetId = game.id('VILLAGER');
    const task = { kind: 'SLEEPING', caption: call(game).caption };
    const announcement = call(game);
    expect(game.state.night?.noise).toEqual([]);
    const active = game.view(seer);
    expect(active.currentTask).toEqual({ kind: 'NIGHT', steps: [expect.objectContaining({ kind: 'SEER' })] });
    expect(game.view(wolf).wolfTeammates).toBeUndefined();
    game.rejects({ type: 'WOLF_PICK', actorId: wolf, targetId }, 'INVALID_PHASE')
      .rejects({ type: 'ANSWER_NOISE', actorId: seer, answer: 0 }, 'FORBIDDEN');
    expect(viewFor(game.state, 'HOST')).toMatchObject({ nightStatus: 'Đang chờ lượt gọi', pendingPlayerIds: [] });
    for (const id of game.ids().filter((id) => id !== seer)) {
      expect(game.view(id).currentTask).toEqual(task);
      expect(game.view(id).currentCall).toEqual(announcement);
    }
    game.act({ type: 'USE_ABILITY', actorId: seer, stepId: 'INSPECT', input: { targetId: wolf } });
    for (const id of game.ids()) {
      expect(game.view(id).currentTask).toEqual(task);
      expect(game.view(id).currentCall).toEqual(announcement);
    }
    expect(game.view(seer).privateResults).toEqual([]);
  });

  it('runs two online nights through the Hunter prompt and finishes at Victory Check A', () => {
    const game = online({ HUNTER: 1, WEREWOLF: 1, VILLAGER: 4 });
    const wolf = game.id('WEREWOLF');
    const hunter = game.id('HUNTER');
    game.chooseBite(game.id('VILLAGER')).expires();
    game.startVoting().voteAll(() => null);
    game.chooseBite(hunter).expires();
    expect(game.state.phase).toBe('NIGHT_DEATH_TRIGGERS');
    expect(game.checks()).toEqual(['A', 'B']);
    expect(game.view(wolf)).toMatchObject({ currentTask: { kind: 'SLEEPING' } });
    expect(game.view(wolf).currentCall).toBeUndefined();
    expect(viewFor(game.state, hunter)).toMatchObject({ kind: 'DEAD_SCREEN', shot: { targets: expect.arrayContaining([wolf]) } });
    game.act({ type: 'HUNTER_SHOT', actorId: hunter, targetId: wolf });
    expect(viewFor(game.state, hunter)).toMatchObject({ kind: 'GAME_END', checkpoint: 'A', winners: [{ kind: 'VILLAGE' }] });
    expect(game.checks()).toEqual(['A', 'B', 'A']);
    expect(applyCommand(game.state, { type: 'WOLF_CONFIRM', actorId: wolf }, { now: game.state.now }))
      .toMatchObject({ ok: false, error: 'INVALID_PHASE' });
  });
});
