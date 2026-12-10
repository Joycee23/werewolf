import { reject } from '../reject.js';
import { isLiving, livingPlayers } from '../state.js';
import type { RoleDefinition } from './registry.js';

export const vampire: RoleDefinition = {
  implemented: true,
  nightSteps: () => [{ id: 'VAMPIRE_ATTACK', required: false }],
  abilityView: (state, player, task) => ({
    id: task.id, kind: 'VAMPIRE', optional: true,
    targets: livingPlayers(state).filter(({ id }) => id !== player.id).map(({ id }) => id),
  }),
  confirmAbility: (state, player, _task, { targetId }) => {
    if (!isLiving(state, targetId) || targetId === player.id) {
      reject('INVALID_TARGET', 'Ma Cà Rồng phải chọn một người khác còn sống.');
    }
    return { targetId };
  },
  attackOrder: 20,
  nightAttacks: (state, player) => {
    const victim = state.night?.abilities.find(({ id, playerId }) =>
      id === 'VAMPIRE_ATTACK' && playerId === player.id)?.input?.targetId;
    return isLiving(state, victim) ? [{ victim, cause: 'VAMPIRE', source: player.id, protectable: true }] : [];
  },
  // D-12, D-19
  hunterVampireTarget: true,
  interceptsAttack: (_state, _player, attack) => attack.cause === 'WOLF',
  victory: {
    kind: 'VAMPIRE',
    satisfied: (_state, player, living) => player.status === 'ALIVE'
      && living.every((other) =>
        (other.team === 'LOVERS' ? other.baseFaction : other.currentFaction) === 'NEUTRAL'),
  },
};
