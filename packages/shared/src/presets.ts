import { roleCounts } from './roles.js';
import type { RoleCounts } from './roles.js';

// TODO(rules): Confirm the provisional lineups. The plan lists sizes but omits role counts.
export const ROLE_PRESETS = {
  4: { WEREWOLF: 1, VILLAGER: 3 },
  5: { WEREWOLF: 1, HUNTER: 1, VILLAGER: 3 },
  6: { WEREWOLF: 2, SEER: 1, BODYGUARD: 1, VILLAGER: 2 },
  8: { WEREWOLF: 2, SEER: 1, WITCH: 1, VILLAGER: 4 },
  10: { WEREWOLF: 3, SEER: 1, BODYGUARD: 1, WITCH: 1, VILLAGER: 4 },
  12: { WEREWOLF: 4, SEER: 1, BODYGUARD: 1, WITCH: 1, HUNTER: 1, VILLAGER: 4 },
  16: { WEREWOLF: 4, SEER: 1, BODYGUARD: 1, WITCH: 1, HUNTER: 1, VILLAGER: 8 },
} as const satisfies Record<number, Partial<RoleCounts>>;

const PRESET_SIZES = [16, 12, 10, 8, 6, 5, 4] as const;

export function presetFor(playerCount: number): RoleCounts | undefined {
  if (!Number.isSafeInteger(playerCount)) return undefined;
  const size = PRESET_SIZES.find((size) => size <= playerCount);
  if (size === undefined) return undefined;
  const counts = roleCounts(ROLE_PRESETS[size]);
  counts.VILLAGER += playerCount - size;
  return counts;
}
