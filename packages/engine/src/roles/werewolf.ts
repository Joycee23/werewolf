import type { PackOptions, PlayerCommand, PlayerId } from '@masoi/shared';
import { reject } from '../reject.js';
import type { GameState, PackSelection, PlayerState } from '../state.js';
import { isLiving, livingPlayers, record } from '../state.js';
import { RoleRegistry } from './registry.js';
import type { RoleDefinition } from './registry.js';

export const werewolf: RoleDefinition = { implemented: true };

// D-01 / D-03: the pack spans effective roles. Teammate views contain IDs only.
export function isPackMember(state: GameState, player: PlayerState): boolean {
  return player.currentFaction === 'WEREWOLF' && player.team !== 'LOVERS'
    && (player.packStartsRound ?? 1) <= state.round;
}

export function packTargets(state: GameState): PlayerId[] {
  return livingPlayers(state).filter((player) => player.currentFaction !== 'WEREWOLF').map((player) => player.id);
}

type PackPick = Extract<PlayerCommand, { type: 'WOLF_PICK' }>;
type PackPlan = Pick<PackSelection, 'extraTargetIds' | 'sacrificeCub'>;

function packBonus(state: GameState) {
  for (const role of Object.values(RoleRegistry)) {
    const bonus = role.packBonus?.(state);
    if (bonus) return bonus;
  }
}

export function packOptions(state: GameState, pick: PackSelection): PackOptions | undefined {
  const bonus = packBonus(state);
  if (!bonus) return undefined;
  const extraTargetLimit = Math.min(2, Math.max(0, packTargets(state).length - 1));
  return {
    extraTargetLimit, canSacrificeCub: bonus.sacrificeId !== undefined,
    extraTargetIds: pick.extraTargetIds ?? [], sacrificeCub: pick.sacrificeCub ?? false,
  };
}

export function allWolfTargets(state: GameState): PlayerId[] {
  const { targets } = state.night!.pack;
  const sides = livingPlayers(state).flatMap((player) => {
    const target = RoleRegistry[player.effectiveRole]?.wolfSideTarget?.(state, player);
    return target === undefined ? [] : [target];
  });
  const allTargets = [...new Set([...targets, ...sides])];
  return state.night!.calls ? allTargets.filter((id) => isLiving(state, id)) : allTargets;
}

function samePlan(first: PackPlan, second: PackPlan): boolean {
  return (first.sacrificeCub ?? false) === (second.sacrificeCub ?? false)
    && (first.extraTargetIds?.length ?? 0) === (second.extraTargetIds?.length ?? 0)
    && (first.extraTargetIds ?? []).every((target, index) => target === second.extraTargetIds?.[index]);
}

function timeoutPrimary(selections: PackSelection[]): PlayerId | undefined {
  // D-02: count selections, including picks awaiting confirmation.
  const counts = new Map<PlayerId, number>();
  for (const { target } of selections) {
    if (target !== null) counts.set(target, (counts.get(target) ?? 0) + 1);
  }
  const highest = Math.max(0, ...counts.values());
  const leaders = [...counts].filter(([, count]) => count === highest).map(([target]) => target);
  return leaders.length === 1 ? leaders[0] : undefined;
}

export function updatePack(state: GameState, timedOut = false): void {
  const { pack, abilities } = state.night!;
  const legal = new Set(packTargets(state));
  pack.selections = pack.selections.filter(({ playerId }) =>
    state.players.some((player) => player.id === playerId && player.status === 'ALIVE' && isPackMember(state, player)));
  const sacrificeId = packBonus(state)?.sacrificeId;

  for (const pick of pack.selections) {
    if (pick.target !== null && !legal.has(pick.target)) {
      pick.target = null;
      pick.confirmed = false;
    }
    if (pick.target === null || pick.extraTargetIds?.some((target) => !legal.has(target))
      || (pick.sacrificeCub && sacrificeId === undefined)) {
      if (pick.extraTargetIds?.length || pick.sacrificeCub) pick.confirmed = false;
      delete pick.extraTargetIds;
      delete pick.sacrificeCub;
    }
  }

  if (pack.finalized) {
    if ((pack.targets.length === 0 || pack.selections.length > 0)
      && pack.targets.every((target) => legal.has(target))
      && (pack.sacrificeId === undefined || pack.sacrificeId === sacrificeId)) return;
    pack.finalized = false;
    pack.targets = [];
    delete pack.sacrificeId;
    record(state, { kind: 'INTERNAL' }, 'PACK_REOPENED');
  }
  if (abilities.some(({ provides, status }) => provides === 'WOLF_MEMBERSHIP' && status === 'PENDING')) return;

  const [first] = pack.selections;
  const agreed = first?.target != null && pack.selections.every((pick) =>
    pick.confirmed && pick.target === first.target && samePlan(pick, first));
  const hasChoices = pack.selections.length > 0 && legal.size > 0;
  if (hasChoices && !agreed && !timedOut) return;

  const primary = agreed ? first.target! : timedOut ? timeoutPrimary(pack.selections) : undefined;
  // TODO(rules): D-02 defines timeout plurality for the primary bite. A Cub bonus here
  // requires a confirmed pack agreement, even when the primary is chosen by timeout.
  pack.targets = primary === undefined ? [] : [primary, ...(agreed ? first.extraTargetIds ?? [] : [])];
  if (agreed && first.sacrificeCub && sacrificeId !== undefined) pack.sacrificeId = sacrificeId;
  pack.finalized = true;
  record(state, { kind: 'INTERNAL' }, 'PACK_FINALIZED', {
    targets: pack.targets, timedOut, ...(pack.sacrificeId !== undefined ? { sacrificeId: pack.sacrificeId } : {}),
  });
}

function pickPlan(state: GameState, command: PackPick, selection: PackSelection): void {
  const legal = packTargets(state);
  if (!legal.includes(command.targetId)) reject('INVALID_TARGET', 'Mục tiêu của bầy Sói không hợp lệ.');
  const { extraTargetIds = [], sacrificeCub = false } = command;
  const options = packOptions(state, selection);
  const limit = options?.extraTargetLimit ?? 0;
  if (!Array.isArray(extraTargetIds) || typeof sacrificeCub !== 'boolean'
    || (sacrificeCub && !options?.canSacrificeCub)
    || ((sacrificeCub || extraTargetIds.length > 0) && extraTargetIds.length !== limit)
    || (extraTargetIds.length > 0 && options?.canSacrificeCub && !sacrificeCub)
    || new Set(extraTargetIds).size !== extraTargetIds.length
    || Array.from(extraTargetIds).some((target) => target === command.targetId || !legal.includes(target))) {
    reject('INVALID_TARGET', 'Mục tiêu bổ sung hoặc lựa chọn hy sinh của bầy Sói không hợp lệ.');
  }

  selection.target = command.targetId;
  selection.confirmed = false;
  if (extraTargetIds.length) selection.extraTargetIds = legal.filter((target) => extraTargetIds.includes(target));
  else delete selection.extraTargetIds;
  if (sacrificeCub) selection.sacrificeCub = true;
  else delete selection.sacrificeCub;
}

export function actForPack(state: GameState, player: PlayerState, command: PackPick | { type: 'WOLF_CONFIRM' }): void {
  const { pack } = state.night!;
  const selection = pack.selections.find((pick) => pick.playerId === player.id);
  if (!selection) reject('FORBIDDEN', 'Bạn không tham gia chọn mục tiêu của bầy Sói.');
  if (pack.finalized) reject('ALREADY_COMPLETED', 'Bầy Sói đã chốt mục tiêu.');
  if (command.type === 'WOLF_PICK') {
    pickPlan(state, command, selection);
  } else {
    if (selection.target === null) reject('INVALID_TARGET', 'Hãy chọn mục tiêu trước khi xác nhận.');
    if (selection.confirmed) reject('ALREADY_COMPLETED', 'Bạn đã xác nhận mục tiêu này.');
    selection.confirmed = true;
  }
  record(state, { kind: 'INTERNAL' }, command.type, {
    playerId: player.id, targetId: selection.target,
    ...(selection.extraTargetIds ? { extraTargetIds: selection.extraTargetIds } : {}),
    ...(selection.sacrificeCub ? { sacrificeCub: true } : {}),
  });
}
