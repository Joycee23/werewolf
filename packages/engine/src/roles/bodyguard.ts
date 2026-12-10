import { reject } from '../reject.js';
import { isLiving, livingPlayers } from '../state.js';
import type { GameState, PlayerState } from '../state.js';
import type { RoleDefinition } from './registry.js';

function previousTarget(state: GameState, player: PlayerState) {
  const { guardedRound, guardedTarget } = player.roleState.flags;
  return guardedRound === state.round - 1 ? guardedTarget : null;
}

export const bodyguard: RoleDefinition = {
  implemented: true,
  nightSteps: () => [{ id: 'PROTECT', required: false }],
  abilityView: (state, player, task) => ({
    id: task.id, kind: 'BODYGUARD', optional: true,
    targets: livingPlayers(state).filter(({ id }) => id !== previousTarget(state, player)).map(({ id }) => id),
  }),
  confirmAbility: (state, player, _task, { targetId }) => {
    if (!isLiving(state, targetId)) reject('INVALID_TARGET', 'Bảo Vệ phải chọn một người còn sống.');
    // D-09: self is legal; only an immediately preceding night restricts the choice.
    if (targetId === previousTarget(state, player)) {
      reject('INVALID_TARGET', 'Không thể bảo vệ cùng một người trong hai đêm liên tiếp.');
    }
    player.roleState.flags.guardedRound = state.round;
    player.roleState.flags.guardedTarget = targetId;
    return { targetId };
  },
  protects: (state, player, attack) =>
    attack.protectable && (state.settings.bodyguardScope === 'ALL_ROLES' || attack.cause === 'WOLF')
    && player.roleState.flags.guardedRound === state.round && player.roleState.flags.guardedTarget === attack.victim,
};
