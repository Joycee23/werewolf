import { expect } from 'vitest';
import { applyCommand, createGame, pendingDeadline, tick, viewFor } from '@masoi/engine';
import type { EngineResult, GameEvent, GameState } from '@masoi/engine';
import { defaultSettings, roleCounts } from '@masoi/shared';
import type {
  Command, GameSettings, JudgmentChoice, LivingView, NightStepView, PlayerId, RejectCode, RoleCounts, RoleId, SeatInput,
} from '@masoi/shared';

export function seatsFor(count: number): SeatInput[] {
  return Array.from({ length: count }, (_, index) => ({ id: `p${index + 1}`, name: `Người chơi ${index + 1}` }));
}

export function unwrap(result: EngineResult): Extract<EngineResult, { ok: true }> {
  if (!result.ok) throw new Error(`${result.error}: ${result.message}`);
  return result;
}

export class Game {
  state: GameState;
  events: GameEvent[];

  constructor(counts: Partial<RoleCounts>, overrides: Partial<GameSettings> = {}, seed = 'lửa-trại') {
    const settings: GameSettings = { ...defaultSettings(overrides.ruleMode), playMode: 'IN_PERSON',
      ...overrides, roles: roleCounts(counts) };
    const seats = seatsFor(Object.values(settings.roles).reduce((total, count) => total + count, 0));
    ({ state: this.state, events: this.events } = unwrap(createGame({ gameId: 'trận-1', seed, settings, seats, now: 0 })));
  }

  ids(role?: RoleId): PlayerId[] {
    return this.state.players
      .filter(({ status, baseRole }) => status === 'ALIVE' && (!role || role === baseRole)).map(({ id }) => id);
  }

  id(role: RoleId): PlayerId {
    const id = this.ids(role)[0];
    if (!id) throw new Error(`No living ${role}`);
    return id;
  }

  act(command: Command) {
    ({ state: this.state, events: this.events } = unwrap(applyCommand(this.state, command, { now: this.state.now })));
    return this;
  }

  rejects(command: Command, code: RejectCode) {
    const before = JSON.stringify(this.state);
    expect(applyCommand(this.state, command, { now: this.state.now })).toMatchObject({ ok: false, error: code });
    expect(JSON.stringify(this.state)).toBe(before);
    return this;
  }

  expires() {
    const now = pendingDeadline(this.state);
    if (now === null) throw new Error('No pending deadline');
    ({ state: this.state, events: this.events } = unwrap(tick(this.state, { now })));
    return this;
  }

  player(id: PlayerId) {
    return this.state.players.find((player) => player.id === id)!;
  }

  view(id: PlayerId): LivingView {
    const view = viewFor(this.state, id);
    if (view.kind !== 'PLAYER') throw new Error(`Expected living player, saw ${view.kind}`);
    return view;
  }

  steps(id: PlayerId): NightStepView[] {
    const task = this.view(id).currentTask;
    if (task.kind !== 'NIGHT') throw new Error('Expected a night task');
    return task.steps;
  }

  solveNoise() {
    for (const { playerId, answer, completed } of this.state.night!.noise) {
      if (!completed) this.act({ actorId: playerId, type: 'ANSWER_NOISE', answer });
    }
    return this;
  }

  chooseBite(targetId: PlayerId) {
    for (const { playerId } of this.state.night!.pack.selections) {
      this.act({ actorId: playerId, type: 'WOLF_PICK', targetId });
      this.act({ actorId: playerId, type: 'WOLF_CONFIRM' });
    }
    return this;
  }

  skipAbilities() {
    for (const task of this.state.night!.abilities) {
      if (task.status === 'PENDING' && !task.required) {
        this.act({ actorId: task.playerId, type: 'SKIP_ABILITY', stepId: task.id });
      }
    }
    return this;
  }

  night(targetId: PlayerId) {
    return this.chooseBite(targetId).skipAbilities().solveNoise();
  }

  startVoting() {
    return this.act({ actorId: 'HOST', type: 'START_VOTING' });
  }

  vote(actorId: PlayerId, targetId: PlayerId | null) {
    return this.act({ actorId, type: 'SELECT_VOTE', targetId }).act({ actorId, type: 'LOCK_VOTE' });
  }

  voteAll(selection: (voterId: PlayerId) => PlayerId | null) {
    for (const voterId of this.ids()) this.vote(voterId, selection(voterId));
    return this;
  }

  judgeAll(choice: (candidateId: PlayerId, voterId: PlayerId) => JudgmentChoice) {
    for (const candidateId of this.state.vote!.candidates) {
      for (const actorId of this.ids()) {
        this.act({ actorId, type: 'SELECT_JUDGMENT', candidateId, choice: choice(candidateId, actorId) })
          .act({ actorId, type: 'LOCK_VOTE', candidateId });
      }
    }
    return this;
  }

  remove(playerId: PlayerId) {
    return this.act({ actorId: 'HOST', type: 'REMOVE_PLAYER', playerId });
  }

  eventTypes() {
    return this.events.map(({ entry }) => entry.type);
  }

  checks() {
    return this.state.log.filter(({ entry }) => entry.type === 'VICTORY_CHECK').map(({ entry }) => entry.checkpoint);
  }
}
