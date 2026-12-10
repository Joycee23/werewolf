import { reject } from '../reject.js';
import type { GameState, PlayerState } from '../state.js';
import { livingPlayers, privateResult } from '../state.js';
import type { RoleDefinition } from './registry.js';

function recruitTarget(state: GameState, player: PlayerState) {
  const targetId = state.night?.abilities.find(({ id, playerId }) =>
    id === 'RECRUIT' && playerId === player.id)?.input?.targetId;
  return state.players.find(({ id, status }) => id === targetId && status !== 'REMOVED');
}

export const cultLeader: RoleDefinition = {
  implemented: true,
  nightSteps: () => [{ id: 'RECRUIT', required: false }],
  abilityView: (state, player, task) => ({
    id: task.id, kind: 'CULT_LEADER', optional: true,
    targets: livingPlayers(state).filter(({ id }) => id !== player.id).map(({ id }) => id),
  }),
  confirmAbility: (state, player, _task, { targetId }) => {
    const target = livingPlayers(state).find(({ id }) => id === targetId && id !== player.id);
    if (!target) reject('INVALID_TARGET', 'Giáo Chủ phải chọn một người khác còn sống.');
    return { targetId: target.id };
  },
  // D-20: only the leader receives recruitment results. Membership has no death trigger.
  beforeNightDeaths: (state, player) => {
    const target = recruitTarget(state, player);
    if (target) target.inCult = true;
  },
  afterNight: (state, player) => {
    const target = recruitTarget(state, player);
    if (target) privateResult(state, player, { type: 'CULT_RECRUITED', round: state.round, targetId: target.id });
  },
  victory: {
    kind: 'CULT',
    satisfied: (_state, player, living) => player.status === 'ALIVE'
      && living.every((other) => other.id === player.id || other.inCult),
  },
};
