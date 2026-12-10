import { record, roleNotice } from '../state.js';
import type { RoleDefinition } from './registry.js';

export const cursed: RoleDefinition = {
  implemented: true,
  // D-17: only an unblocked bite schedules conversion. Faction changes at the next night start.
  interceptsAttack: (_state, player, attack) => {
    if (attack.cause !== 'WOLF' || !attack.protectable || player.currentFaction === 'WEREWOLF') return false;
    player.roleState.flags.convertPending = true;
    return true;
  },
  afterNight: (state, player) => {
    if (player.roleState.flags.convertPending) {
      roleNotice(state, player, 'Bạn đã bị Sói cắn và sẽ gia nhập phe Sói từ đêm tiếp theo.');
    }
  },
  onNightStart: (state, player) => {
    if (!player.roleState.flags.convertPending) return;
    delete player.roleState.flags.convertPending;
    player.currentFaction = 'WEREWOLF';
    record(state, { kind: 'PLAYER_PRIVATE', playerIds: [player.id] }, 'CURSED_CONVERTED');
  },
};
