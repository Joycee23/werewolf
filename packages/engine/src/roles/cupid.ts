import { reject } from '../reject.js';
import { linkLovers } from '../relationships.js';
import { livingPlayers } from '../state.js';
import type { RoleDefinition } from './registry.js';

export const cupid: RoleDefinition = {
  implemented: true,
  // D-13: choose before the pack finalizes so opposing Lovers can leave the pack.
  nightSteps: (state) => state.round === 1
    ? [{ id: 'PAIR_LOVERS', required: false, provides: 'WOLF_MEMBERSHIP' }] : [],
  abilityNeeded: (state) => livingPlayers(state).filter(({ loverId }) => loverId === null).length >= 2,
  abilityView: (state, _player, task) => ({
    id: task.id, kind: 'CUPID', optional: true, targetCount: 2,
    targets: livingPlayers(state).filter(({ loverId }) => loverId === null).map(({ id }) => id),
  }),
  confirmAbility: (state, _player, _task, { targetIds }) => {
    if (!Array.isArray(targetIds) || targetIds.length !== 2 || targetIds[0] === targetIds[1]) {
      reject('INVALID_TARGET', 'Hãy chọn hai người khác nhau để ghép đôi.');
    }
    const eligible = livingPlayers(state).filter(({ loverId }) => loverId === null);
    const [first, second] = targetIds.map((id) => eligible.find((candidate) => candidate.id === id));
    if (!first || !second) reject('INVALID_TARGET', 'Chỉ có thể ghép đôi hai người còn sống chưa có người yêu.');
    linkLovers(state, first, second);
    return { targetIds: [first.id, second.id] };
  },
  // D-13 (owner confirmed): Cupid wins with the Village unless Cupid is personally on an opposing Lovers team.
};
