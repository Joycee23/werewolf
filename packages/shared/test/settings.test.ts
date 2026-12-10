import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS, ROLE_CATALOGUE, ROLE_IDS, V30_VOTING_DURATIONS, balanceScore, defaultSettings,
  presetFor, roleCounts, validateSettings,
} from '@masoi/shared';

describe('catalogue, configuration and lobby presets', () => {
  it('catalogues 20 roles and Villager with source metadata', () => {
    expect(ROLE_IDS).toHaveLength(21);
    expect(ROLE_CATALOGUE.WEREWOLF).toEqual({
      nameVi: 'Ma Sói', nameEn: 'Werewolf', baseFaction: 'WEREWOLF', strength: -6, noiseLevel: 10, singleton: false,
    });
    expect(ROLE_CATALOGUE.TWINS).toMatchObject({ strength: 2, noiseLevel: 20, singleton: false });
    expect(ROLE_CATALOGUE.DRUNK).toMatchObject({ strength: [-2, 4], noiseLevel: 'EFFECTIVE' });
    expect(ROLE_CATALOGUE.VILLAGER).toMatchObject({ strength: 1, noiseLevel: 30, singleton: false });
  });

  it('provides the v3.1 defaults and independent settings', () => {
    expect(DEFAULT_SETTINGS).toMatchObject({
      ruleMode: 'V31', deathReveal: 'REVEAL', bodyguardScope: 'WEREWOLF_ONLY', witchKnowsVictim: true,
      wolfCubMode: 'NEXT_NIGHT', winnerMode: 'MULTIPLE', showHistory: true, discussionSeconds: 120,
      readyToVote: true, votingSeconds: 45, judgment: false, nightTimeoutSeconds: 90,
      drunkPool: ['WEREWOLF', 'VILLAGER'], bots: { difficulty: 'BASIC' }, chatEnabled: true,
    });
    expect(validateSettings(DEFAULT_SETTINGS)).toEqual([]);
    const editable = defaultSettings();
    editable.roles.WEREWOLF = 3;
    expect(defaultSettings().roles.WEREWOLF).toBe(1);
  });

  it.each(V30_VOTING_DURATIONS)('accepts V30 voting duration %s and no night deadline', (votingSeconds) => {
    expect(validateSettings({ ...defaultSettings('V30'), votingSeconds })).toEqual([]);
  });

  it('rejects invalid mode options, values and role collections', () => {
    expect(validateSettings({ ...defaultSettings('V30'), votingSeconds: 45, nightTimeoutSeconds: 90 }))
      .toEqual(expect.arrayContaining([expect.objectContaining({ field: 'votingSeconds' }), expect.objectContaining({ field: 'nightTimeoutSeconds' })]));
    expect(validateSettings({ ...defaultSettings(), judgment: true, votingSeconds: null, discussionSeconds: 0 }))
      .toEqual(expect.arrayContaining(['judgment', 'votingSeconds', 'discussionSeconds'].map((field) => expect.objectContaining({ field }))));
    expect(validateSettings({ ...defaultSettings(), roles: roleCounts({ TWINS: 1, WITCH: 2, HUNTER: -1 }) }))
      .toHaveLength(3);
    expect(validateSettings({ ...defaultSettings(), roles: roleCounts({ TWINS: 2 }), drunkPool: ['TWINS'] }))
      .toEqual([expect.objectContaining({ field: 'drunkPool' })]);
    expect(validateSettings({ ...defaultSettings(), roles: { WEREWOLF: 1, UNKNOWN: 3 } }))
      .toEqual([expect.objectContaining({ field: 'roles' })]);
  });

  it.each([4, 5, 6, 8, 10, 12, 16])('provides a complete preset for %s seats', (count) => {
    const preset = presetFor(count)!;
    expect(Object.values(preset).reduce((total, slots) => total + slots, 0)).toBe(count);
    expect(preset.WEREWOLF).toBeGreaterThan(0);
    expect(validateSettings({ ...defaultSettings(), roles: preset })).toEqual([]);
  });

  it('fills intervening counts with Villagers and scores the role strengths', () => {
    expect(presetFor(3)).toBeUndefined();
    expect(presetFor(7.5)).toBeUndefined();
    expect(presetFor(7)).toEqual({ ...presetFor(6), VILLAGER: presetFor(6)!.VILLAGER + 1 });
    expect(presetFor(9)).toEqual({ ...presetFor(8), VILLAGER: presetFor(8)!.VILLAGER + 1 });
    expect(presetFor(15)).toEqual({ ...presetFor(12), VILLAGER: presetFor(12)!.VILLAGER + 3 });
    expect(balanceScore({ WEREWOLF: 2, SEER: 1, WITCH: 1, VILLAGER: 3 })).toBe(2);
    expect(balanceScore({ DRUNK: 1 })).toBe(1);
  });
});
