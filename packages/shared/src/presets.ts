import { roleCounts } from './roles.js';
import type { RoleCounts } from './roles.js';

export const ROLE_PRESETS = {
  4: { WEREWOLF: 1, SEER: 1, VILLAGER: 2 },
  5: { WEREWOLF: 1, SEER: 1, CURSED: 1, VILLAGER: 2 },
  6: { WEREWOLF: 2, SEER: 1, BODYGUARD: 1, VILLAGER: 2 },
  8: { WEREWOLF: 2, SEER: 1, WITCH: 1, HUNTER: 1, CUPID: 1, VILLAGER: 2 },
  10: { WEREWOLF: 2, WOLF_CUB: 1, SEER: 1, BODYGUARD: 1, WITCH: 1, HUNTER: 1, IDIOT: 1, VILLAGER: 2 },
  12: { WEREWOLF: 3, WOLF_SEER: 1, SEER: 1, BODYGUARD: 1, WITCH: 1, HUNTER: 1, CUPID: 1, MAYOR: 1, TANNER: 1, VILLAGER: 1 },
  16: { WEREWOLF: 3, BIG_BAD_WOLF: 1, SEER: 1, BODYGUARD: 1, WITCH: 1, HUNTER: 1, CUPID: 1, TWINS: 2,
    TOUGH_GUY: 1, PRINCE: 1, MAYOR: 1, VAMPIRE: 1, VILLAGER: 1 },
} as const satisfies Record<number, Partial<RoleCounts>>;

const PRESET_SIZES = [16, 12, 10, 8, 6, 5, 4] as const;

export function presetFor(playerCount: number): RoleCounts | undefined {
  if (!Number.isSafeInteger(playerCount)) return undefined;
  const size = PRESET_SIZES.find((size) => size <= playerCount);
  if (size === undefined) return undefined;
  const counts = roleCounts(ROLE_PRESETS[size]);
  const extraWolves = size === 16 ? Math.floor((playerCount - size) / 4) : 0;
  counts.WEREWOLF += extraWolves;
  counts.VILLAGER += playerCount - size - extraWolves;
  return counts;
}
