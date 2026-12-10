import { livingPlayers } from '../state.js';
import { RoleRegistry } from './registry.js';
import type { RoleDefinition } from './registry.js';

export const hunter: RoleDefinition = {
  implemented: true,
  // D-12: prompt resolution feeds back into the same queue, before the checkpoint.
  onDeath: (_state, player) => ({ kind: 'HUNTER_SHOT', playerId: player.id }),
  resolveDeathPrompt: (state, player, targetId) => {
    if (targetId !== null) {
      state.deathQueue.push({ victim: targetId, cause: 'HUNTER', source: player.id, protectable: false });
    }
    const count = state.players.length;
    const clockwise = (seat: number) => (seat - player.seat + count) % count;
    const distance = (seat: number) => Math.min(clockwise(seat), count - clockwise(seat));
    const [nearest] = livingPlayers(state).filter((candidate) =>
      RoleRegistry[candidate.effectiveRole]?.hunterVampireTarget).sort((first, second) =>
      distance(first.seat) - distance(second.seat) || clockwise(first.seat) - clockwise(second.seat));
    if (nearest) {
      state.deathQueue.push({ victim: nearest.id, cause: 'HUNTER_VAMPIRE', source: player.id, protectable: false });
    }
  },
};
