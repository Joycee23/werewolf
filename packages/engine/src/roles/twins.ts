import { record } from '../state.js';
import type { RoleDefinition } from './registry.js';

export const twins: RoleDefinition = {
  implemented: true,
  // D-14: setup links the pair just before the first night opens.
  onSetup: (state) => {
    const [first, second] = state.players.filter(({ baseRole }) => baseRole === 'TWINS');
    if (!first || !second) return;
    first.twinId = second.id;
    second.twinId = first.id;
    const playerIds = [first.id, second.id];
    record(state, { kind: 'ROLE_GROUP', playerIds }, 'TWINS_LINKED', { playerIds });
  },
  roleWarning: 'Không được công khai vai Sinh Đôi hoặc ám chỉ mối quan hệ Sinh Đôi.',
};
