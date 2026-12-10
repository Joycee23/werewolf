import type { GameState, PlayerState } from './state.js';
import { isLiving, record } from './state.js';

// D-13: classify the relationship using base factions at the time of pairing.
export function linkLovers(state: GameState, first: PlayerState, second: PlayerState): void {
  first.loverId = second.id;
  second.loverId = first.id;
  if (first.baseFaction !== second.baseFaction) first.team = second.team = 'LOVERS';
  record(state, { kind: 'ROLE_GROUP', playerIds: [first.id, second.id] }, 'LOVERS_LINKED', {
    playerIds: [first.id, second.id],
  });
}

export function enqueueLoverDeath(state: GameState, victim: PlayerState): void {
  if (isLiving(state, victim.loverId)) {
    state.deathQueue.push({ victim: victim.loverId, cause: 'LOVER', source: victim.id, protectable: false });
  }
}

export function areLoversOnOwnTeam(first: PlayerState, second: PlayerState): boolean {
  return first.team === 'LOVERS' && second.team === 'LOVERS'
    && first.loverId === second.id && second.loverId === first.id;
}
