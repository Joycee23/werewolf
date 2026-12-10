import type { RoleDefinition } from './registry.js';

export const tanner: RoleDefinition = {
  implemented: true,
  // D-21: only a confirmed day execution qualifies.
  victory: {
    kind: 'TANNER',
    satisfied: (state, player) => state.resolution?.period === 'DAY'
      && state.resolution.deaths.some((death) =>
        death.victim === player.id && (death.cause === 'VOTE' || death.cause === 'JUDGMENT')),
  },
};
