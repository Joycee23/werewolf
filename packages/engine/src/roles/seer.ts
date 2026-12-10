import { reject } from '../reject.js';
import { isLiving, livingPlayers, privateResult } from '../state.js';
import type { RoleDefinition } from './registry.js';

export const seer: RoleDefinition = {
  implemented: true,
  nightSteps: () => [{ id: 'INSPECT', required: false }],
  abilityView: (state, player, task) => ({
    id: task.id, kind: 'SEER', optional: true,
    targets: livingPlayers(state).filter(({ id }) => id !== player.id).map(({ id }) => id),
  }),
  confirmAbility: (state, player, _task, { targetId }) => {
    if (targetId === player.id || !isLiving(state, targetId)) {
      reject('INVALID_TARGET', 'Tiên Tri phải chọn một người chơi khác còn sống.');
    }
    return { targetId };
  },
  afterNight: (state, player) => {
    const targetId = state.night?.abilities.find((step) => step.playerId === player.id && step.id === 'INSPECT')?.input?.targetId;
    const target = state.players.find((other) => other.id === targetId && other.status !== 'REMOVED');
    if (!target) return;
    // D-10: return a category, never an exact role.
    const result = target.currentFaction === 'WEREWOLF' ? 'WEREWOLF'
      : target.effectiveRole === 'VAMPIRE' ? 'VAMPIRE' : 'NEITHER';
    privateResult(state, player, { type: 'SEER_RESULT', round: state.round, targetId: target.id, result });
  },
};
