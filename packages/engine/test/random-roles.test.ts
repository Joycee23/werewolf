import { describe, expect, it } from 'vitest';
import { createGame } from '@masoi/engine';
import { balanceScore, defaultSettings, randomRoleSet, roleSetupIssues, validateSettings } from '@masoi/shared';
import { seatsFor } from './game.js';

function rng(seed: number): () => number {
  let x = seed;
  return () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; };
}

describe('random role sets', () => {
  it('defaults to a random role set', () => {
    expect(defaultSettings().roleMode).toBe('RANDOM');
    expect(roleSetupIssues(defaultSettings().roles, 7, 'RANDOM')).toEqual([]);
    expect(roleSetupIssues(defaultSettings().roles, 3, 'RANDOM')).toHaveLength(1);
  });

  it('draws a valid, roughly balanced set for every player count and the game starts', () => {
    for (let players = 4; players <= 30; players++) {
      for (let seed = 1; seed <= 12; seed++) {
        const roles = randomRoleSet(players, rng(seed * 97 + players));
        const settings = { ...defaultSettings(), roles };
        expect(roleSetupIssues(roles, players)).toEqual([]);
        expect(validateSettings(settings)).toEqual([]);
        expect(roles.SEER).toBe(1);
        expect(roles.WEREWOLF).toBeGreaterThanOrEqual(1);
        expect(Math.abs(balanceScore(roles))).toBeLessThanOrEqual(12);
        const game = createGame({ gameId: 'g', seed: 's' + seed, settings, seats: seatsFor(players), now: 0 });
        expect(game.ok).toBe(true);
      }
    }
  });

  it('varies between games', () => {
    const sets = new Set(Array.from({ length: 20 }, (_, i) => JSON.stringify(randomRoleSet(10, rng(i + 1)))));
    expect(sets.size).toBeGreaterThan(3);
  });
});
