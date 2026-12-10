import type { PlayerState } from './state.js';

export function areLoversOnOwnTeam(first: PlayerState, second: PlayerState): boolean {
  return first.team === 'LOVERS' && second.team === 'LOVERS'
    && first.loverId === second.id && second.loverId === first.id;
}
