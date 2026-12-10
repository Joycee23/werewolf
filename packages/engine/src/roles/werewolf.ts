import type { PlayerId } from '@masoi/shared';
import { reject } from '../reject.js';
import type { GameState, PlayerState } from '../state.js';
import { livingPlayers, record } from '../state.js';
import type { RoleDefinition } from './registry.js';

export const werewolf: RoleDefinition = { implemented: true };

// D-01 / D-03: the pack spans effective roles. Teammate views contain IDs only.
export function isPackMember(player: PlayerState): boolean {
  return player.currentFaction === 'WEREWOLF' && player.team !== 'LOVERS';
}

export function packTargets(state: GameState): PlayerId[] {
  return livingPlayers(state).filter((player) => player.currentFaction !== 'WEREWOLF').map((player) => player.id);
}

export function updatePack(state: GameState, timedOut = false): void {
  const { pack } = state.night!;
  const legal = new Set(packTargets(state));
  pack.selections = pack.selections.filter(({ playerId }) =>
    state.players.some((player) => player.id === playerId && player.status === 'ALIVE' && isPackMember(player)));
  for (const pick of pack.selections) {
    if (pick.target !== null && !legal.has(pick.target)) {
      pick.target = null;
      pick.confirmed = false;
    }
  }

  if (pack.finalized) {
    if (pack.targets.every((target) => legal.has(target)) && pack.selections.length > 0) return;
    pack.finalized = false;
    pack.targets = [];
    record(state, { kind: 'INTERNAL' }, 'PACK_REOPENED');
  }

  let targets: PlayerId[];
  const first = pack.selections[0]?.target;
  if (pack.selections.length === 0 || legal.size === 0) {
    targets = [];
  } else if (first && pack.selections.every((pick) => pick.confirmed && pick.target === first)) {
    targets = [first];
  } else if (timedOut) {
    // D-02: the deadline counts selections, including picks awaiting confirmation.
    const counts = new Map<PlayerId, number>();
    for (const { target } of pack.selections) {
      if (target !== null) counts.set(target, (counts.get(target) ?? 0) + 1);
    }
    const highest = Math.max(0, ...counts.values());
    const leaders = [...counts].filter(([, count]) => count === highest).map(([target]) => target);
    targets = leaders.length === 1 ? leaders : [];
  } else {
    return;
  }

  pack.finalized = true;
  pack.targets = targets;
  record(state, { kind: 'INTERNAL' }, 'PACK_FINALIZED', { targets, timedOut });
}

export function actForPack(
  state: GameState, player: PlayerState, command: { type: 'WOLF_PICK'; targetId: PlayerId } | { type: 'WOLF_CONFIRM' },
): void {
  const { pack } = state.night!;
  const selection = pack.selections.find((pick) => pick.playerId === player.id);
  if (!selection) reject('FORBIDDEN', 'Bạn không tham gia chọn mục tiêu của bầy Sói.');
  if (pack.finalized) reject('ALREADY_COMPLETED', 'Bầy Sói đã chốt mục tiêu.');
  if (command.type === 'WOLF_PICK') {
    // D-04 / v3.1 §3.2
    if (!packTargets(state).includes(command.targetId)) reject('INVALID_TARGET', 'Mục tiêu của bầy Sói không hợp lệ.');
    selection.target = command.targetId;
    selection.confirmed = false;
  } else {
    if (selection.target === null) reject('INVALID_TARGET', 'Hãy chọn mục tiêu trước khi xác nhận.');
    if (selection.confirmed) reject('ALREADY_COMPLETED', 'Bạn đã xác nhận mục tiêu này.');
    selection.confirmed = true;
  }
  record(state, { kind: 'INTERNAL' }, command.type, { playerId: player.id, targetId: selection.target });
}
