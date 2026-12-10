import { roleNotice } from '../state.js';
import type { RoleDefinition } from './registry.js';

export const toughGuy: RoleDefinition = {
  implemented: true,
  // D-18: delayed death is independent of protection on the following night.
  interceptsAttack: (state, player, attack) => {
    if (attack.cause !== 'WOLF' || !attack.protectable) return false;
    if (!player.doomed) {
      player.doomed = true;
      player.roleState.flags.doomedRound = state.round;
    }
    return true;
  },
  attackOrder: 30,
  nightAttacks: (state, player) => player.doomed && player.roleState.flags.doomedRound !== state.round
    ? [{ victim: player.id, cause: 'TOUGH_GUY', protectable: false }] : [],
  afterNight: (state, player) => {
    if (player.roleState.flags.doomedRound === state.round) {
      roleNotice(state, player, 'Bạn đã bị Sói cắn và sẽ chết vào cuối đêm tiếp theo.');
    }
  },
};
