import { ROLE_CATALOGUE } from '@masoi/shared';
import { reject } from '../reject.js';
import { isLiving, livingPlayers, record, roleNotice } from '../state.js';
import { RoleRegistry } from './registry.js';
import type { RoleDefinition } from './registry.js';

export const doppelganger: RoleDefinition = {
  implemented: true,
  nightSteps: (state) => state.round === 1 ? [{ id: 'CHOOSE_COPY', required: false }] : [],
  abilityView: (state, player, task) => ({
    id: task.id, kind: 'DOPPELGANGER', optional: true,
    targets: livingPlayers(state).filter(({ id }) => id !== player.id).map(({ id }) => id),
  }),
  confirmAbility: (state, player, _task, { targetId }) => {
    if (!isLiving(state, targetId) || targetId === player.id) {
      reject('INVALID_TARGET', 'Nhân Bản phải chọn một người khác còn sống.');
    }
    player.roleState.flags.copyTarget = targetId;
    return { targetId };
  },
  // D-15: copy at the confirmed death, preserving base role and resetting ability uses.
  onAnyDeath: (state, player, death) => {
    if (death.victim !== player.roleState.flags.copyTarget) return;
    const target = state.players.find(({ id }) => id === death.victim)!;
    const previousRole = player.effectiveRole;
    const previousFaction = player.currentFaction;
    player.effectiveRole = target.effectiveRole;
    player.currentFaction = target.currentFaction;
    player.packStartsRound = state.round + 1;
    player.roleState = { usesRemaining: { ...RoleRegistry[target.effectiveRole]?.initialUses }, flags: {} };
    record(state, { kind: 'INTERNAL' }, 'ROLE_COPIED', { playerId: player.id, targetId: target.id, role: player.effectiveRole });

    // TODO(rules): D-15 defers copied active abilities until next night. Revisit v3.1 §10.3
    // if night resolution is split so a later action can remain open after a confirmed death.
    const message = `Bạn đã sao chép vai ${ROLE_CATALOGUE[player.effectiveRole].nameVi}.`;
    if (state.resolution?.period === 'NIGHT') {
      roleNotice(state, player, message);
    } else {
      player.pendingRoleNotice = { role: previousRole, faction: previousFaction, message };
    }
  },
};
