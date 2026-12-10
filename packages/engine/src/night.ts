import type { NightStepView, PlayerCommand } from '@masoi/shared';
import { buildNoise } from './noise.js';
import { reject } from './reject.js';
import { RoleRegistry } from './roles/registry.js';
import { isPackMember, packTargets, updatePack } from './roles/werewolf.js';
import type { AbilityTask, DeathEvent, GameState, NightDependency, PlayerState } from './state.js';
import { deadlineAt, livingPlayers, record } from './state.js';

export function startNight(state: GameState): void {
  state.phase = 'NIGHT';
  state.round++;
  state.deadline = deadlineAt(state, state.settings.nightTimeoutSeconds);
  state.readyIds = [];
  state.vote = null;
  state.resolution = null;
  const living = livingPlayers(state);
  for (const player of living) RoleRegistry[player.effectiveRole]?.onNightStart?.(state, player);
  state.night = {
    noise: living.map((player) => buildNoise(state, player)),
    abilities: living.flatMap((player) => (RoleRegistry[player.effectiveRole]?.nightSteps?.(state, player) ?? [])
      .map((step) => ({ ...step, playerId: player.id, status: 'PENDING' }))),
    pack: {
      finalized: false, targets: [],
      selections: living.filter(isPackMember).map(({ id }) => ({ playerId: id, target: null, confirmed: false })),
    },
  };
  record(state, { kind: 'PUBLIC' }, 'NIGHT_STARTED');
  record(state, { kind: 'INTERNAL' }, 'NIGHT_TASKS_BUILT', { tasks: structuredClone(state.night) });
  updatePack(state);
}

function unmetDependency(state: GameState, task: AbilityTask): NightDependency | undefined {
  const { pack, abilities } = state.night!;
  // Pack modifiers can wait for WOLF_PRIMARY and provide WOLF_TARGET for downstream roles.
  return task.dependsOn?.find(({ key }) =>
    ((key === 'WOLF_PRIMARY' || key === 'WOLF_TARGET') && !pack.finalized)
    || abilities.some((step) => step.provides === key && step.status === 'PENDING'));
}

export function nightStepsFor(state: GameState, player: PlayerState): NightStepView[] {
  const { pack, abilities } = state.night!;
  const views: NightStepView[] = [];
  const selection = pack.selections.find(({ playerId }) => playerId === player.id);
  if (selection) {
    views.push(pack.finalized ? { id: 'WOLF_TARGET', kind: 'DONE' } : {
      id: 'WOLF_TARGET', kind: 'WOLF_TARGET', targets: packTargets(state),
      selected: selection.target, confirmed: selection.confirmed,
    });
  }
  for (const task of abilities.filter(({ playerId }) => playerId === player.id)) {
    if (task.status !== 'PENDING') {
      views.push({ id: task.id, kind: 'DONE' });
      continue;
    }
    const dependency = unmetDependency(state, task);
    if (dependency) {
      views.push({ id: task.id, kind: 'WAITING', waitingFor: dependency.key, message: dependency.message });
      continue;
    }
    const view = RoleRegistry[player.effectiveRole]?.abilityView?.(state, player, task);
    if (view) views.push(view);
  }
  return views;
}

export function actOnAbility(
  state: GameState, player: PlayerState,
  command: Extract<PlayerCommand, { type: 'USE_ABILITY' | 'SKIP_ABILITY' }>,
): void {
  const task = state.night!.abilities.find((task) => task.playerId === player.id && task.id === command.stepId);
  if (!task) reject('FORBIDDEN', 'Bạn không có thao tác này.');
  if (task.status !== 'PENDING') reject('ALREADY_COMPLETED', 'Bạn đã hoàn tất thao tác này.');
  const dependency = unmetDependency(state, task);
  if (dependency) reject('DEPENDENCY_PENDING', dependency.message);
  if (command.type === 'SKIP_ABILITY') {
    if (task.required) reject('REQUIRED_ACTION', 'Bạn phải hoàn tất thao tác này để trận đấu tiếp tục.');
    task.status = 'SKIPPED';
  } else {
    const confirm = RoleRegistry[player.effectiveRole]?.confirmAbility;
    if (!confirm || typeof command.input !== 'object' || command.input === null || Array.isArray(command.input)) {
      reject('INVALID_COMMAND', 'Thao tác ban đêm không hợp lệ.');
    }
    task.input = confirm(state, player, task, command.input);
    task.status = 'DONE';
  }
  record(state, { kind: 'INTERNAL' }, command.type, {
    playerId: player.id, stepId: task.id, ...(task.input ? { input: structuredClone(task.input) } : {}),
  });
}

export function updateNightAfterRemoval(state: GameState, player: PlayerState): void {
  const night = state.night!;
  night.noise = night.noise.filter(({ playerId }) => playerId !== player.id);
  for (const ability of night.abilities) {
    if (ability.playerId === player.id && ability.status === 'PENDING') ability.status = 'CANCELLED';
  }
  updatePack(state);
}

export function expireNight(state: GameState): void {
  const night = state.night!;
  updatePack(state, true);
  for (const task of night.noise) {
    if (!task.completed) {
      task.completed = true;
      record(state, { kind: 'INTERNAL' }, 'NOISE_TIMED_OUT', { playerId: task.playerId });
    }
  }
  for (const task of night.abilities) {
    if (task.status === 'PENDING' && !task.required) {
      task.status = 'SKIPPED';
      record(state, { kind: 'INTERNAL' }, 'ABILITY_TIMED_OUT', { playerId: task.playerId, stepId: task.id });
    }
  }
  state.deadline = null;
}

export function nightIsComplete(state: GameState): boolean {
  const { pack, noise, abilities } = state.night!;
  return pack.finalized && noise.every((task) => task.completed)
    && abilities.every((task) => task.status !== 'PENDING');
}

export function resolveNightAttacks(state: GameState): DeathEvent[] {
  const living = livingPlayers(state);
  const attacks: DeathEvent[] = state.night!.pack.targets
    .map((victim) => ({ victim, cause: 'WOLF', protectable: true }));
  for (const player of living) {
    attacks.push(...(RoleRegistry[player.effectiveRole]?.nightAttacks?.(state, player) ?? []));
  }

  const deaths: DeathEvent[] = [];
  for (const attack of attacks) {
    const victim = living.find(({ id }) => id === attack.victim);
    if (!victim) continue;
    record(state, { kind: 'INTERNAL' }, 'ATTACK', { attack });
    // D-08: protection precedes healing, then the victim's immunity/conversion hooks.
    const prevented = living.some((player) => RoleRegistry[player.effectiveRole]?.protects?.(state, player, attack))
      || living.some((player) => RoleRegistry[player.effectiveRole]?.heals?.(state, player, attack))
      || RoleRegistry[victim.effectiveRole]?.interceptsAttack?.(state, victim, attack);
    if (prevented) record(state, { kind: 'INTERNAL' }, 'ATTACK_PREVENTED', { attack });
    else deaths.push(attack);
  }
  return deaths;
}

export function deliverNightResults(state: GameState): void {
  for (const player of livingPlayers(state)) RoleRegistry[player.effectiveRole]?.afterNight?.(state, player);
}

export function nightPendingPlayers(state: GameState): PlayerState[] {
  const { pack, noise, abilities } = state.night!;
  return livingPlayers(state).filter(({ id }) => noise.some((task) => task.playerId === id && !task.completed)
    || abilities.some((task) => task.playerId === id && task.status === 'PENDING')
    || (!pack.finalized && pack.selections.some((pick) => pick.playerId === id)));
}
