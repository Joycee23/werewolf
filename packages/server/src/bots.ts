import { createHash } from 'node:crypto';
import type { AbilityInput, LivingView, NightCallView, NightStepView, PlayerCommand, PlayerId, PlayerView } from '@masoi/shared';

type Random = () => number;
type Decision = (random: Random) => PlayerCommand;
export type BotDelay = number | readonly [min: number, max: number];
export type BotSchedule = { readyAt?: number; call?: NightCallView };

export function seededNumber(seed: string, counter: number): number {
  return createHash('sha256').update(seed).update(':').update(String(counter)).digest().readUInt32BE() / 2 ** 32;
}

function pick<T>(items: readonly T[], random: Random): T {
  return items[Math.floor(random() * items.length)]!;
}

function voteTarget(view: LivingView, candidates: PlayerId[], random: Random): PlayerId {
  const others = candidates.filter((id) => id !== view.self.id);
  const eligible = others.length ? others : candidates;
  const previous = new Set(view.votes.flatMap(({ stage, ballots }) =>
    stage === 'JUDGMENT' ? [] : ballots.flatMap(({ selection }) => selection === null ? [] : [selection])));
  const weighted = eligible.flatMap((id) => previous.has(id) ? [id, id, id] : [id, id]);
  return pick(weighted, random);
}

function packDecision(step: Extract<NightStepView, { kind: 'WOLF_TARGET' }>): Decision | undefined {
  const { firstPick, selected, confirmed, options, targets } = step;
  if (firstPick && (firstPick.targetId !== selected
    || !!firstPick.sacrificeCub !== !!options?.sacrificeCub
    || (firstPick.extraTargetIds ?? []).join(',') !== (options?.extraTargetIds ?? []).join(','))) {
    return () => ({ type: 'WOLF_PICK', ...firstPick });
  }
  if (selected !== null) return confirmed ? undefined : () => ({ type: 'WOLF_CONFIRM' });
  if (!targets.length) return undefined;

  return (random) => {
    const targetId = pick(targets, random);
    const sacrificeCub = !!options?.canSacrificeCub && random() < 0.15;
    const extraTargetIds: PlayerId[] = [];
    if (options && (!options.canSacrificeCub || sacrificeCub)) {
      const available = targets.filter((id) => id !== targetId);
      while (extraTargetIds.length < options.extraTargetLimit) {
        const index = Math.floor(random() * available.length);
        extraTargetIds.push(available.splice(index, 1)[0]!);
      }
    }
    return { type: 'WOLF_PICK', targetId, extraTargetIds, sacrificeCub };
  };
}

function nightDecision(step: NightStepView): Decision | undefined {
  const act = (input: AbilityInput): PlayerCommand => ({ type: 'USE_ABILITY', stepId: step.id, input });
  const skip = (): PlayerCommand => ({ type: 'SKIP_ABILITY', stepId: step.id });
  switch (step.kind) {
    case 'DONE':
    case 'WAITING': return undefined;
    case 'WOLF_TARGET': return packDecision(step);
    case 'WITCH':
      return (random) => {
        const input: AbilityInput = {};
        if (step.healRemaining && step.wolfTargets?.length && random() < 0.5) {
          input.heal = { targetId: pick(step.wolfTargets, random) };
        }
        const poisonTargets = step.poisonTargets.filter((id) => id !== input.heal?.targetId);
        if (step.poisonRemaining && poisonTargets.length && random() < 0.08) {
          input.poisonTargetId = pick(poisonTargets, random);
        }
        return input.heal || input.poisonTargetId ? act(input) : skip();
      };
    case 'CUPID':
      if (step.targets.length < step.targetCount) return step.optional ? skip : undefined;
      return (random) => {
        const first = pick(step.targets, random);
        return act({ targetIds: [first, pick(step.targets.filter((id) => id !== first), random)] });
      };
    case 'BIG_BAD_WOLF': {
      const directions = (['LEFT', 'RIGHT'] as const).filter((direction) => step.directions[direction]);
      return directions.length ? (random) => act({ direction: pick(directions, random) }) : step.optional ? skip : undefined;
    }
    default:
      return step.targets.length ? (random) => act({ targetId: pick(step.targets, random) }) : step.optional ? skip : undefined;
  }
}

export function botDecision(view: PlayerView, revealMayor: boolean): Decision | undefined {
  if (view.kind === 'DEAD_SCREEN' && view.shot) {
    const { targets } = view.shot;
    return (random) => ({ type: 'HUNTER_SHOT', targetId: targets.length ? pick(targets, random) : null });
  }
  if (view.kind !== 'PLAYER') return undefined;
  if (view.canRevealRole && revealMayor) return () => ({ type: 'REVEAL_ROLE' });

  const task = view.currentTask;
  switch (task.kind) {
    case 'NIGHT': {
      const { noise } = task;
      if (noise && !noise.completed) {
        const answer = noise.operator === '+' ? noise.left + noise.right : noise.left - noise.right;
        return () => ({ type: 'ANSWER_NOISE', answer });
      }
      for (const step of task.steps) {
        const decide = nightDecision(step);
        if (decide) return decide;
      }
      return undefined;
    }
    case 'DISCUSSION':
      return task.canReady && !task.ready ? () => ({ type: 'READY_TO_VOTE' }) : undefined;
    case 'VOTE':
      if (task.ballot.locked) return undefined;
      if (task.ballot.selection !== undefined) return () => ({ type: 'LOCK_VOTE' });
      if (task.candidates.length) {
        return (random) => ({ type: 'SELECT_VOTE', targetId: voteTarget(view, task.candidates, random) });
      }
      return task.canAbstain ? () => ({ type: 'SELECT_VOTE', targetId: null }) : undefined;
    case 'JUDGMENT': {
      const next = task.candidates.find(({ ballot }) => !ballot.locked);
      if (!next) return undefined;
      if (next.ballot.selection !== undefined) return () => ({ type: 'LOCK_VOTE', candidateId: next.candidateId });
      return (random) => ({
        type: 'SELECT_JUDGMENT', candidateId: next.candidateId, choice: random() < 0.6 ? 'DEATH' : 'LIFE',
      });
    }
    case 'WAITING':
    case 'SLEEPING': return undefined;
  }
}

export class BotManager {
  private readonly timers = new Map<PlayerId, { timer: NodeJS.Timeout; schedule: BotSchedule }>();
  private readonly pending = new Set<PlayerId>();
  private readonly minDelay: number;
  private readonly maxDelay: number;
  private delayCounter = 0;

  constructor(delay: BotDelay, private readonly seed: string) {
    [this.minDelay, this.maxDelay] = typeof delay === 'number' ? [delay, delay] : delay;
  }

  discussionReadyAt(id: PlayerId, gameId: string, deadline: number, seconds: number, humansReady: boolean): number {
    const duration = seconds * 1000;
    const start = deadline - duration;
    const fraction = 0.55 + 0.30 * seededNumber(this.seed + ':ready:' + gameId + ':' + deadline + ':' + id, 0);
    return humansReady ? start : start + Math.ceil(duration * fraction);
  }

  sync(actionable: Map<PlayerId, BotSchedule>, now: number, submit: (id: PlayerId, callId?: string) => Promise<void>): void {
    for (const [id, { timer, schedule }] of this.timers) {
      const next = actionable.get(id);
      if (next && next.readyAt === schedule.readyAt && next.call?.callId === schedule.call?.callId) continue;
      clearTimeout(timer);
      this.timers.delete(id);
    }
    for (const [id, schedule] of actionable) {
      if (this.timers.has(id) || this.pending.has(id)) continue;
      const { readyAt, call } = schedule;
      let delay = readyAt === undefined
        ? this.minDelay + Math.floor(seededNumber(this.seed, this.delayCounter++) * (this.maxDelay - this.minDelay + 1))
        : Math.min(2 ** 31 - 1, Math.max(0, readyAt - now));
      if (call?.endsAt !== undefined) {
        // Leave time for the pack's pick, confirmation and any follow-up action.
        delay = Math.min(delay, Math.max(0, Math.floor((call.endsAt - now) / 4)));
      }
      const timer = setTimeout(() => {
        this.timers.delete(id);
        this.pending.add(id);
        void submit(id, call?.callId);
      }, delay);
      this.timers.set(id, { timer, schedule });
    }
  }

  complete(id: PlayerId): void {
    this.pending.delete(id);
  }

  stop(): void {
    for (const { timer } of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
  }
}
