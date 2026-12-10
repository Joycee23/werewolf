import type { NightStepView, PlayerCommand } from '@masoi/shared';
import { buildNoise } from './noise.js';
import { reject } from './reject.js';
import { RoleRegistry } from './roles/registry.js';
import { allWolfTargets, isPackMember, packOptions, packTargets, updatePack } from './roles/werewolf.js';
import type { AbilityTask, DeathEvent, GameState, NightDependency, PlayerState } from './state.js';
import { deadlineAt, livingPlayers, record, roleNotice } from './state.js';

export function startNight(state: GameState): void {
  state.phase = 'NIGHT';
  state.round++;
  state.deadline = deadlineAt(state, state.settings.nightTimeoutSeconds);
  state.readyIds = [];
  state.vote = null;
  state.resolution = null;
  const living = livingPlayers(state);
  for (const player of living) {
    if (player.pendingRoleNotice) {
      roleNotice(state, player, player.pendingRoleNotice.message);
      delete player.pendingRoleNotice;
    }
    RoleRegistry[player.effectiveRole]?.onNightStart?.(state, player);
  }
  state.night = {
    noise: living.map((player) => buildNoise(state, player)),
    abilities: living.flatMap((player) => (RoleRegistry[player.effectiveRole]?.nightSteps?.(state, player) ?? [])
      .map((step) => ({ ...step, playerId: player.id, status: 'PENDING' }))),
    pack: {
      finalized: false, targets: [],
      selections: living.filter((player) => isPackMember(state, player))
        .map(({ id }) => ({ playerId: id, target: null, confirmed: false })),
    },
  };
  record(state, { kind: 'PUBLIC' }, 'NIGHT_STARTED');
  record(state, { kind: 'INTERNAL' }, 'NIGHT_TASKS_BUILT', { tasks: structuredClone(state.night) });
  refreshNightTasks(state);
}

function abilityNeeded(state: GameState, task: AbilityTask): boolean {
  const player = state.players.find(({ id }) => id === task.playerId)!;
  return RoleRegistry[player.effectiveRole]?.abilityNeeded?.(state, player, task) ?? true;
}

function unmetDependency(state: GameState, task: AbilityTask): NightDependency | undefined {
  const { pack, abilities } = state.night!;
  // Pack modifiers can wait for WOLF_PRIMARY and provide WOLF_TARGET for downstream roles.
  return task.dependsOn?.find(({ key }) =>
    ((key === 'WOLF_PRIMARY' || key === 'WOLF_TARGET') && !pack.finalized)
    || abilities.some((step) => step.provides === key && step.status === 'PENDING' && abilityNeeded(state, step)));
}

function abilityPending(state: GameState, task: AbilityTask): boolean {
  return task.status === 'PENDING' && (!!unmetDependency(state, task) || abilityNeeded(state, task));
}

export function refreshNightTasks(state: GameState): void {
  const { abilities } = state.night!;
  for (const task of abilities) {
    if (task.status === 'PENDING' && !task.dependsOn?.length && !abilityNeeded(state, task)) {
      task.status = 'CANCELLED';
      record(state, { kind: 'INTERNAL' }, 'ABILITY_CANCELLED', { playerId: task.playerId, stepId: task.id });
    }
  }
  updatePack(state);
  for (const task of abilities) {
    if (task.status !== 'DONE') continue;
    const player = state.players.find(({ id }) => id === task.playerId)!;
    const valid = RoleRegistry[player.effectiveRole]?.abilityStillValid;
    if (player.status === 'ALIVE' && valid && !valid(state, player, task)) {
      task.status = 'PENDING';
      delete task.input;
      record(state, { kind: 'INTERNAL' }, 'ABILITY_REOPENED', { playerId: task.playerId, stepId: task.id });
    }
  }
}

export function nightStepsFor(state: GameState, player: PlayerState): NightStepView[] {
  const { pack, abilities } = state.night!;
  const views: NightStepView[] = [];
  const selection = pack.selections.find(({ playerId }) => playerId === player.id);
  if (selection) {
    const options = pack.finalized ? undefined : packOptions(state, selection);
    const firstPick = !pack.finalized && pack.selections.length > 1 ? firstPackPick(state) : undefined;
    views.push(pack.finalized ? { id: 'WOLF_TARGET', kind: 'DONE' } : {
      id: 'WOLF_TARGET', kind: 'WOLF_TARGET', targets: packTargets(state),
      selected: selection.target, confirmed: selection.confirmed,
      ...(options ? { options } : {}),
      ...(firstPick ? { firstPick } : {}),
      teammatePicks: pack.selections.filter((pick) => pick.playerId !== player.id)
        .map(({ playerId, target, confirmed, extraTargetIds, sacrificeCub }) => ({
          playerId, targetId: target, confirmed,
          ...(extraTargetIds ? { extraTargetIds } : {}),
          ...(sacrificeCub ? { sacrificeCub } : {}),
        })),
    });
  }
  for (const task of abilities.filter(({ playerId }) => playerId === player.id)) {
    if (!abilityPending(state, task)) {
      views.push({ id: task.id, kind: 'DONE' });
      continue;
    }
    const dependency = unmetDependency(state, task);
    if (dependency) {
      views.push({ id: task.id, kind: 'WAITING', waitingFor: dependency.key, message: dependency.message,
        ...(task.required ? { required: true } : {}) });
      continue;
    }
    const view = RoleRegistry[player.effectiveRole]?.abilityView?.(state, player, task);
    if (view) views.push(view);
  }
  return views;
}

function firstPackPick(state: GameState): Extract<NightStepView, { kind: 'WOLF_TARGET' }>['firstPick'] {
  // Share the earliest current plan with the pack, including when a human picks first.
  const picks = new Map(state.night!.pack.selections.map((pick) => [pick.playerId, pick]));
  for (const { entry } of state.log) {
    if (entry.round !== state.round || entry.type !== 'WOLF_PICK' || typeof entry.playerId !== 'string') continue;
    const pick = picks.get(entry.playerId);
    if (!pick || pick.target === null) continue;
    return {
      targetId: pick.target,
      ...(pick.extraTargetIds ? { extraTargetIds: pick.extraTargetIds } : {}),
      ...(pick.sacrificeCub ? { sacrificeCub: true } : {}),
    };
  }
}

export function actOnAbility(
  state: GameState, player: PlayerState,
  command: Extract<PlayerCommand, { type: 'USE_ABILITY' | 'SKIP_ABILITY' }>,
): void {
  const task = state.night!.abilities.find((task) => task.playerId === player.id && task.id === command.stepId);
  if (!task) reject('FORBIDDEN', 'Bạn không có thao tác này.');
  if (!abilityPending(state, task)) reject('ALREADY_COMPLETED', 'Bạn đã hoàn tất thao tác này.');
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
  refreshNightTasks(state);
}

export function updateNightAfterRemoval(state: GameState, player: PlayerState): void {
  const night = state.night!;
  night.noise = night.noise.filter(({ playerId }) => playerId !== player.id);
  for (const ability of night.abilities) {
    if (ability.playerId === player.id && ability.status === 'PENDING') ability.status = 'CANCELLED';
  }
  refreshNightTasks(state);
}

export function expireNight(state: GameState): void {
  const night = state.night!;
  for (const task of night.noise) {
    if (!task.completed) {
      task.completed = true;
      record(state, { kind: 'INTERNAL' }, 'NOISE_TIMED_OUT', { playerId: task.playerId });
    }
  }
  for (const task of night.abilities) {
    if (task.status === 'PENDING' && (!task.required || task.timeout === 'SKIP')) {
      task.status = 'SKIPPED';
      record(state, { kind: 'INTERNAL' }, 'ABILITY_TIMED_OUT', { playerId: task.playerId, stepId: task.id });
    }
  }
  updatePack(state, true);
  state.deadline = null;
}

export function nightIsComplete(state: GameState): boolean {
  const { pack, noise, abilities } = state.night!;
  return pack.finalized && noise.every((task) => task.completed)
    && abilities.every((task) => !abilityPending(state, task));
}

export function resolveNightAttacks(state: GameState): DeathEvent[] {
  const living = livingPlayers(state);
  const attacks: DeathEvent[] = allWolfTargets(state)
    .map((victim) => ({ victim, cause: 'WOLF', protectable: true }));
  const { sacrificeId } = state.night!.pack;
  if (sacrificeId !== undefined) attacks.push({ victim: sacrificeId, cause: 'WOLF', protectable: false });
  const attackOrder = (player: PlayerState) => RoleRegistry[player.effectiveRole]?.attackOrder ?? 10;
  for (const player of [...living].sort((first, second) => attackOrder(first) - attackOrder(second))) {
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
  for (const player of living) RoleRegistry[player.effectiveRole]?.beforeNightDeaths?.(state, player);
  return deaths;
}

export function deliverNightResults(state: GameState): void {
  for (const player of livingPlayers(state)) RoleRegistry[player.effectiveRole]?.afterNight?.(state, player);
}

export function nightPendingPlayers(state: GameState): PlayerState[] {
  const { pack, noise, abilities } = state.night!;
  return livingPlayers(state).filter(({ id }) => noise.some((task) => task.playerId === id && !task.completed)
    || abilities.some((task) => task.playerId === id && abilityPending(state, task))
    || (!pack.finalized && pack.selections.some((pick) => pick.playerId === id)));
}
