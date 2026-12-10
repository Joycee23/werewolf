import { reject } from '../reject.js';
import { isLiving, livingPlayers, privateResult } from '../state.js';
import type { RoleDefinition } from './registry.js';

export const wolfSeer: RoleDefinition = {
  implemented: true,
  nightSteps: () => [{ id: 'FIND_SEER', required: false }],
  abilityView: (state, _player, task) => ({
    id: task.id, kind: 'WOLF_SEER', optional: true,
    targets: livingPlayers(state).map(({ id }) => id),
  }),
  confirmAbility: (state, _player, _task, { targetId }) => {
    if (!isLiving(state, targetId)) reject('INVALID_TARGET', 'Sói Pháp Sư phải chọn một người còn sống.');
    return { targetId };
  },
  afterNight: (state, player) => {
    const targetId = state.night?.abilities.find(({ id, playerId }) =>
      id === 'FIND_SEER' && playerId === player.id)?.input?.targetId;
    const target = state.players.find(({ id, status }) => id === targetId && status !== 'REMOVED');
    if (!target) return;
    // D-11: report only whether the effective role is Seer.
    privateResult(state, player, {
      type: 'WOLF_SEER_RESULT', round: state.round, targetId: target.id,
      result: target.effectiveRole === 'SEER' ? 'SEER' : 'NOT_SEER',
    });
  },
};
