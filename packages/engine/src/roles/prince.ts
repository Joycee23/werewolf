import { record } from '../state.js';
import type { RoleDefinition } from './registry.js';

export const prince: RoleDefinition = {
  implemented: true,
  // D-23: reveal even under NO_REVEAL and cancel the whole execution.
  vote: {
    cancelExecution: (player, state) => {
      if (player.revealedRole === undefined) {
        player.revealedRole = player.effectiveRole;
        record(state, { kind: 'PUBLIC' }, 'ROLE_REVEALED', { playerId: player.id, role: player.effectiveRole });
      }
      return true;
    },
  },
};
