import type { RoleDefinition } from './registry.js';

// The D-19 through D-21 victory conditions are available to the checkpoint evaluator.
export const tanner: RoleDefinition = {
  implemented: false,
  victory: {
    kind: 'TANNER',
    satisfied: (state, player) => state.resolution?.period === 'DAY'
      && state.resolution.deaths.some((death) =>
        death.victim === player.id && (death.cause === 'VOTE' || death.cause === 'JUDGMENT')),
  },
};

export const vampire: RoleDefinition = {
  implemented: false,
  victory: {
    kind: 'VAMPIRE',
    satisfied: (_state, player, living) => player.status === 'ALIVE'
      && living.every((other) =>
        (other.team === 'LOVERS' ? other.baseFaction : other.currentFaction) === 'NEUTRAL'),
  },
};

export const cultLeader: RoleDefinition = {
  implemented: false,
  victory: {
    kind: 'CULT',
    satisfied: (_state, player, living) => player.status === 'ALIVE'
      && living.every((other) => other.id === player.id || other.inCult),
  },
};
