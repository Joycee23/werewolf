import type { RngState } from './state.js';

export function randomInt(rng: RngState, exclusiveMax: number): number {
  let hash = 2166136261;
  for (let index = 0; index < rng.seed.length; index++) {
    hash = Math.imul(hash ^ rng.seed.charCodeAt(index), 16777619);
  }
  // Mulberry32's mixing function with counter-based state, persisted as JSON.
  let bits = (hash + Math.imul(++rng.counter, 0x6d2b79f5)) | 0;
  bits = Math.imul(bits ^ (bits >>> 15), bits | 1);
  bits ^= bits + Math.imul(bits ^ (bits >>> 7), bits | 61);
  return Math.floor(((bits ^ (bits >>> 14)) >>> 0) / 0x100000000 * exclusiveMax);
}

export function shuffle<T>(items: T[], rng: RngState): T[] {
  for (let index = items.length - 1; index > 0; index--) {
    const other = randomInt(rng, index + 1);
    [items[index], items[other]] = [items[other]!, items[index]!];
  }
  return items;
}
