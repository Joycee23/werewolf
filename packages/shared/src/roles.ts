export type Faction = 'VILLAGE' | 'WEREWOLF' | 'NEUTRAL';
export type NoiseLevel = 10 | 20 | 30;

export interface RoleMetadata {
  readonly nameVi: string;
  readonly nameEn: string;
  readonly baseFaction: Faction;
  readonly strength: number | readonly [minimum: number, maximum: number];
  readonly noiseLevel: NoiseLevel | 'EFFECTIVE';
  readonly singleton: boolean;
}

export const ROLE_CATALOGUE = {
  WEREWOLF: { nameVi: 'Ma Sói', nameEn: 'Werewolf', baseFaction: 'WEREWOLF', strength: -6, noiseLevel: 10, singleton: false },
  WOLF_CUB: { nameVi: 'Sói Con', nameEn: 'Wolf Cub', baseFaction: 'WEREWOLF', strength: -8, noiseLevel: 10, singleton: true },
  WOLF_SEER: { nameVi: 'Sói Pháp Sư', nameEn: 'Wolf Seer', baseFaction: 'WEREWOLF', strength: -3, noiseLevel: 10, singleton: true },
  BIG_BAD_WOLF: { nameVi: 'Sói Trùm', nameEn: 'Big Bad Wolf', baseFaction: 'WEREWOLF', strength: -9, noiseLevel: 10, singleton: true },
  CURSED: { nameVi: 'Bán Sói', nameEn: 'Cursed', baseFaction: 'VILLAGE', strength: -3, noiseLevel: 20, singleton: true },
  DOPPELGANGER: { nameVi: 'Nhân Bản', nameEn: 'Doppelganger', baseFaction: 'NEUTRAL', strength: -4, noiseLevel: 20, singleton: true },
  CUPID: { nameVi: 'Thần Tình Yêu', nameEn: 'Cupid', baseFaction: 'VILLAGE', strength: -3, noiseLevel: 20, singleton: true },
  SEER: { nameVi: 'Tiên Tri', nameEn: 'Seer', baseFaction: 'VILLAGE', strength: 7, noiseLevel: 20, singleton: true },
  BODYGUARD: { nameVi: 'Bảo Vệ', nameEn: 'Bodyguard', baseFaction: 'VILLAGE', strength: 3, noiseLevel: 20, singleton: true },
  WITCH: { nameVi: 'Phù Thủy', nameEn: 'Witch', baseFaction: 'VILLAGE', strength: 4, noiseLevel: 20, singleton: true },
  HUNTER: { nameVi: 'Thợ Săn', nameEn: 'Hunter', baseFaction: 'VILLAGE', strength: 3, noiseLevel: 20, singleton: true },
  TWINS: { nameVi: 'Sinh Đôi', nameEn: 'Twins', baseFaction: 'VILLAGE', strength: 2, noiseLevel: 20, singleton: false },
  TOUGH_GUY: { nameVi: 'Người Cứng Cỏi', nameEn: 'Tough Guy', baseFaction: 'VILLAGE', strength: 3, noiseLevel: 20, singleton: true },
  IDIOT: { nameVi: 'Thằng Ngốc', nameEn: 'Idiot', baseFaction: 'VILLAGE', strength: 2, noiseLevel: 20, singleton: true },
  PRINCE: { nameVi: 'Hoàng Tử', nameEn: 'Prince', baseFaction: 'VILLAGE', strength: 3, noiseLevel: 20, singleton: true },
  MAYOR: { nameVi: 'Thị Trưởng', nameEn: 'Mayor', baseFaction: 'VILLAGE', strength: 2, noiseLevel: 20, singleton: true },
  DRUNK: { nameVi: 'Say Rượu', nameEn: 'Drunk', baseFaction: 'VILLAGE', strength: [-2, 4], noiseLevel: 'EFFECTIVE', singleton: true },
  TANNER: { nameVi: 'Chán Đời', nameEn: 'Tanner', baseFaction: 'NEUTRAL', strength: 1, noiseLevel: 20, singleton: true },
  VAMPIRE: { nameVi: 'Ma Cà Rồng', nameEn: 'Vampire', baseFaction: 'NEUTRAL', strength: 0, noiseLevel: 20, singleton: true },
  CULT_LEADER: { nameVi: 'Giáo Chủ', nameEn: 'Cult Leader', baseFaction: 'NEUTRAL', strength: -7, noiseLevel: 20, singleton: true },
  VILLAGER: { nameVi: 'Dân Làng', nameEn: 'Villager', baseFaction: 'VILLAGE', strength: 1, noiseLevel: 30, singleton: false },
} as const satisfies Record<string, RoleMetadata>;

export type RoleId = keyof typeof ROLE_CATALOGUE;
export type RoleCounts = Record<RoleId, number>;
export const ROLE_IDS = Object.keys(ROLE_CATALOGUE) as RoleId[];

export function isRoleId(value: unknown): value is RoleId {
  return typeof value === 'string' && Object.hasOwn(ROLE_CATALOGUE, value);
}

export function roleCounts(counts: Partial<RoleCounts> = {}): RoleCounts {
  return Object.fromEntries(ROLE_IDS.map((role) => [role, counts[role] ?? 0])) as RoleCounts;
}

export function balanceScore(counts: Partial<RoleCounts>): number {
  return ROLE_IDS.reduce((score, role) => {
    const strength = ROLE_CATALOGUE[role].strength;
    // Use the midpoint of Drunk's documented range for the lobby estimate.
    const estimate = typeof strength === 'number' ? strength : (strength[0] + strength[1]) / 2;
    return score + (counts[role] ?? 0) * estimate;
  }, 0);
}
