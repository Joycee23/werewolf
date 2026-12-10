import { reject } from '../reject.js';
import { record } from '../state.js';
import type { RoleDefinition } from './registry.js';

export const mayor: RoleDefinition = {
  implemented: true,
  vote: {
    // D-24
    canReveal: (player, state) => !player.revealedMayor
      && (state.phase === 'DAY_DISCUSSION' || state.phase === 'VOTING'),
    reveal: (player, state) => {
      if (player.revealedMayor) reject('ALREADY_COMPLETED', 'Bạn đã công khai vai trò Thị Trưởng.');
      player.revealedMayor = true;
      player.revealedRole = player.effectiveRole;
      record(state, { kind: 'PUBLIC' }, 'ROLE_REVEALED', { playerId: player.id, role: player.effectiveRole });
    },
    weight: (player) => player.revealedMayor ? 2 : 1,
  },
};
