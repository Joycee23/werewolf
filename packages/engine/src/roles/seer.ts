import { reject } from '../reject.js';
import { isLiving, livingPlayers, record } from '../state.js';
import type { RoleDefinition } from './registry.js';

export const seer: RoleDefinition = {
  implemented: true,
  nightSteps: () => [{ id: 'INSPECT', required: false }],
  abilityView: (state, _player, task) => ({
    id: task.id, kind: 'SEER', targets: livingPlayers(state).map((player) => player.id), optional: true,
  }),
  confirmAbility: (state, _player, _task, { targetId }) => {
    if (!isLiving(state, targetId)) reject('INVALID_TARGET', 'Tiên Tri phải chọn một người còn sống.');
    return { targetId };
  },
  afterNight: (state, player) => {
    const targetId = state.night?.abilities.find((step) => step.playerId === player.id && step.id === 'INSPECT')?.input?.targetId;
    const target = state.players.find((other) => other.id === targetId && other.status !== 'REMOVED');
    if (!target) return;
    // D-10: return a category, never an exact role.
    const result = target.currentFaction === 'WEREWOLF' ? 'WEREWOLF'
      : target.effectiveRole === 'VAMPIRE' ? 'VAMPIRE' : 'NEITHER';
    player.privateResults.push({ type: 'SEER_RESULT', round: state.round, targetId: target.id, result });
    record(state, { kind: 'PLAYER_PRIVATE', playerIds: [player.id] }, 'SEER_RESULT', { targetId: target.id, result });
  },
};
