import { livingPlayers, record } from '../state.js';
import type { RoleDefinition } from './registry.js';
import { isPackMember } from './werewolf.js';

export const wolfCub: RoleDefinition = {
  implemented: true,
  // D-06: ordinary death grants a one-night bonus only in NEXT_NIGHT mode.
  onDeath: (state) => {
    if (state.settings.wolfCubMode === 'NEXT_NIGHT') {
      state.packBonusRound = state.round + 1;
      record(state, { kind: 'INTERNAL' }, 'PACK_BONUS_SCHEDULED', { bonusRound: state.packBonusRound });
    }
    return undefined;
  },
  packBonus: (state) => {
    if (state.settings.wolfCubMode === 'NEXT_NIGHT') {
      return state.packBonusRound === state.round ? {} : undefined;
    }
    // TODO(rules): Define how to select a sacrifice when multiple effective Cubs are alive.
    const cubs = livingPlayers(state).filter((player) => player.effectiveRole === 'WOLF_CUB' && isPackMember(state, player));
    return cubs.length === 1 ? { sacrificeId: cubs[0]!.id } : undefined;
  },
};
