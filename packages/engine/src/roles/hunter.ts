import type { RoleDefinition } from './registry.js';

export const hunter: RoleDefinition = {
  implemented: true,
  // D-12: prompt resolution feeds back into the same queue, before the checkpoint.
  onDeath: (_state, player) => ({ kind: 'HUNTER_SHOT', playerId: player.id }),
  resolveDeathPrompt: (state, player, targetId) => {
    if (targetId !== null) {
      state.deathQueue.push({ victim: targetId, cause: 'HUNTER', source: player.id, protectable: false });
    }
  },
};
