import { balanceScore, roleCounts } from './roles.js';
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

const WOLF_SPECIALS = ['WOLF_CUB', 'WOLF_SEER', 'BIG_BAD_WOLF'] as const;
const VILLAGE_SPECIALS = ['BODYGUARD', 'WITCH', 'HUNTER', 'CUPID', 'IDIOT', 'TOUGH_GUY', 'PRINCE', 'MAYOR', 'CURSED', 'TWINS'] as const;
const NEUTRALS = [['TANNER', 8], ['DOPPELGANGER', 10], ['VAMPIRE', 12], ['CULT_LEADER', 12]] as const;

/**
 * Draws a random, roughly balanced role set for the player count. `random` returns numbers in [0, 1).
 * About a quarter of the players are wolves, the Seer is always in, specials are drawn at random,
 * Villagers fill the rest, and among many draws the one whose balance score is closest to even wins.
 */
export function randomRoleSet(playerCount: number, random: () => number): RoleCounts {
  const n = Math.max(4, Math.floor(playerCount));
  const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)]!;
  let best: RoleCounts | undefined;
  let bestScore = Infinity;
  for (let attempt = 0; attempt < 80; attempt++) {
    const counts = roleCounts();
    const wolves = Math.max(1, Math.round(n / 4));
    counts.WEREWOLF = wolves;
    if (n >= 8) {
      const specials = Math.min(wolves - 1, Math.floor(random() * (n >= 12 ? 3 : 2)));
      const pool = [...WOLF_SPECIALS].sort(() => random() - .5);
      for (let i = 0; i < specials; i++) { counts[pool[i]!] = 1; counts.WEREWOLF--; }
    }
    counts.SEER = 1;
    let free = n - wolves - 1;
    // Keep about a fifth of the village as plain Villagers.
    let specialSlots = Math.max(0, free - Math.max(1, Math.round(n / 5)));
    if (n >= 8 && specialSlots > 0 && random() < .5) {
      const options = NEUTRALS.filter(([, minimum]) => n >= minimum);
      const [role] = pick(options);
      counts[role] = 1; free--; specialSlots--;
    }
    const pool = [...VILLAGE_SPECIALS].sort(() => random() - .5);
    for (const role of pool) {
      if (specialSlots <= 0) break;
      if (role === 'TWINS') {
        if (specialSlots < 2 || n < 8) continue;
        counts.TWINS = 2; free -= 2; specialSlots -= 2;
      } else {
        counts[role] = 1; free--; specialSlots--;
      }
    }
    counts.VILLAGER = free;
    const score = Math.abs(balanceScore(counts)) + random() * .5;
    if (score < bestScore) { best = counts; bestScore = score; }
    if (bestScore <= 1.5) break;
  }
  return best!;
}
