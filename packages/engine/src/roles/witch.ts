import type { AbilityInput } from '@masoi/shared';
import { reject } from '../reject.js';
import { isLiving, livingPlayers } from '../state.js';
import type { GameState, PlayerState } from '../state.js';
import type { RoleDefinition } from './registry.js';

function potions(state: GameState, player: PlayerState) {
  return state.night?.abilities.find((step) => step.playerId === player.id && step.id === 'POTIONS')?.input;
}

export const witch: RoleDefinition = {
  implemented: true,
  initialUses: { heal: 1, poison: 1 },
  nightSteps: (_state, player) => {
    const { heal, poison } = player.roleState.usesRemaining;
    if (!heal && !poison) return [];
    // D-07: the gate becomes available only when all wolf targets are final.
    return [{
      id: 'POTIONS', required: false,
      dependsOn: [{ key: 'WOLF_TARGET', message: 'Đang chờ bầy Sói chốt mục tiêu.' }],
    }];
  },
  abilityView: (state, player, task) => ({
    id: task.id, kind: 'WITCH', optional: true,
    healRemaining: player.roleState.usesRemaining.heal!,
    poisonRemaining: player.roleState.usesRemaining.poison!,
    ...(state.settings.witchKnowsVictim ? { wolfTargets: [...state.night!.pack.targets] } : {}),
    poisonTargets: livingPlayers(state).filter(({ id }) => id !== player.id).map(({ id }) => id),
  }),
  confirmAbility: (state, player, _task, { heal, poisonTargetId }) => {
    const uses = player.roleState.usesRemaining;
    const known = state.settings.witchKnowsVictim;
    const targets = state.night!.pack.targets;
    if (heal === undefined && poisonTargetId === undefined) {
      reject('INVALID_COMMAND', 'Hãy chọn ít nhất một bình hoặc bấm Bỏ qua.');
    }
    if (heal !== undefined) {
      if (typeof heal !== 'object' || heal === null || Array.isArray(heal)) {
        reject('INVALID_COMMAND', 'Lựa chọn bình cứu không hợp lệ.');
      }
      if (!uses.heal) reject('NO_USES', 'Bình cứu đã hết.');
      if (known ? !targets.includes(heal.targetId!) : heal.targetId !== undefined) {
        reject('INVALID_TARGET', known ? 'Bình cứu chỉ dùng cho mục tiêu của bầy Sói.'
          : 'Không thể chỉ định người được cứu khi mục tiêu của bầy Sói được giữ kín.');
      }
    }
    if (poisonTargetId !== undefined) {
      if (!uses.poison) reject('NO_USES', 'Bình độc đã hết.');
      if (!isLiving(state, poisonTargetId) || poisonTargetId === player.id) {
        reject('INVALID_TARGET', 'Bình độc phải nhắm tới một người khác còn sống.');
      }
    }
    if (known && heal !== undefined && poisonTargetId !== undefined && heal.targetId === poisonTargetId) {
      reject('INVALID_TARGET', 'Không thể dùng cả hai bình cho cùng một người.');
    }

    const input: AbilityInput = {};
    if (heal !== undefined) {
      // TODO(rules): Confirm spending a blind heal when the pack made no bite.
      uses.heal = 0;
      input.heal = known ? { targetId: heal.targetId! } : {};
    }
    if (poisonTargetId !== undefined) {
      uses.poison = 0;
      input.poisonTargetId = poisonTargetId;
    }
    return input;
  },
  nightAttacks: (state, player) => {
    const choice = potions(state, player);
    const victim = choice?.poisonTargetId;
    if (!isLiving(state, victim)) return [];
    // TODO(rules): Confirm blind potion overlap. Accept both uses without a validation oracle;
    // if they coincide, only heal takes effect and both submitted potions are spent.
    if (choice?.heal && !state.settings.witchKnowsVictim && state.night!.pack.targets[0] === victim) return [];
    return [{ victim, cause: 'POISON', source: player.id, protectable: true }];
  },
  heals: (state, player, attack) => {
    const heal = potions(state, player)?.heal;
    // TODO(rules): Define which target blind healing saves when milestone 2 adds multi-target wolf attacks.
    return !!heal && attack.protectable && attack.cause === 'WOLF'
      && attack.victim === (heal.targetId ?? state.night!.pack.targets[0]);
  },
};
