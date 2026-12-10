import type { PlayerId } from '@masoi/shared';
import { reject } from '../reject.js';
import type { GameState } from '../state.js';
import { roleNotice } from '../state.js';
import type { RoleDefinition } from './registry.js';
import { isPackMember, packTargets } from './werewolf.js';

function directions(state: GameState): Partial<Record<'LEFT' | 'RIGHT', PlayerId>> {
  const primary = state.players.find(({ id }) => id === state.night!.pack.targets[0]);
  if (!primary) return {};
  const legal = packTargets(state);
  const count = state.players.length;
  const left = state.players[(primary.seat + count - 1) % count]!.id;
  const right = state.players[(primary.seat + 1) % count]!.id;
  return { ...(legal.includes(left) ? { LEFT: left } : {}), ...(legal.includes(right) ? { RIGHT: right } : {}) };
}

export const bigBadWolf: RoleDefinition = {
  implemented: true,
  // D-03: only the holder sees the Night 1 notice.
  onNightStart: (state, player) => {
    if (state.round === 1) roleNotice(state, player, 'Bạn là Sói Trùm.');
  },
  // D-05: direction is only a choice if both immediate seats are eligible.
  nightSteps: (state, player) => isPackMember(state, player) ? [{
    id: 'WOLF_SIDE', required: true, timeout: 'SKIP', provides: 'WOLF_TARGET',
    dependsOn: [{ key: 'WOLF_PRIMARY', message: 'Đang chờ bầy Sói chốt mục tiêu chính.' }],
  }] : [],
  abilityNeeded: (state, player) => isPackMember(state, player) && Object.keys(directions(state)).length === 2,
  abilityStillValid: (state, player, task) => {
    const side = task.input?.direction;
    return isPackMember(state, player) && state.night!.pack.finalized && task.input?.targetId === state.night!.pack.targets[0]
      && side !== undefined && directions(state)[side] !== undefined;
  },
  abilityView: (state, _player, task) => ({
    id: task.id, kind: 'BIG_BAD_WOLF', directions: directions(state), optional: false,
  }),
  confirmAbility: (state, _player, _task, { direction }) => {
    if ((direction !== 'LEFT' && direction !== 'RIGHT') || !directions(state)[direction]) {
      reject('INVALID_TARGET', 'Hãy chọn một hướng có mục tiêu phụ hợp lệ.');
    }
    return { direction, targetId: state.night!.pack.targets[0]! };
  },
  wolfSideTarget: (state, player) => {
    if (!isPackMember(state, player)) return undefined;
    const available = directions(state);
    const task = state.night!.abilities.find(({ id, playerId }) => id === 'WOLF_SIDE' && playerId === player.id);
    const side = task?.input?.direction;
    if (side && task?.input?.targetId === state.night!.pack.targets[0] && available[side]) return available[side];
    if (available.LEFT && available.RIGHT) return undefined;
    return available.LEFT ?? available.RIGHT;
  },
};
