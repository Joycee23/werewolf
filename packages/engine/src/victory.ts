import type { Checkpoint, Winner, WinnerKind } from '@masoi/shared';
import { areLoversOnOwnTeam } from './relationships.js';
import { RoleRegistry } from './roles/registry.js';
import type { GameState } from './state.js';
import { livingPlayers, record } from './state.js';

const PRIORITY: WinnerKind[] = ['TANNER', 'LOVERS', 'VAMPIRE', 'CULT', 'WEREWOLF', 'VILLAGE'];

export function checkVictory(state: GameState, checkpoint: Checkpoint): boolean {
  if (state.deathQueue.length || state.resolution?.prompt) {
    throw new Error('Victory checkpoint reached before death resolution completed');
  }

  const living = livingPlayers(state);
  const satisfied = new Map<WinnerKind, string[]>();
  for (const player of state.players) {
    if (player.status === 'REMOVED' || player.team === 'LOVERS') continue;
    const victory = RoleRegistry[player.effectiveRole]?.victory;
    if (!victory?.satisfied(state, player, living)) continue;
    satisfied.set(victory.kind, [...(satisfied.get(victory.kind) ?? []), player.id]);
  }

  // D-22: neutrals and opposing-faction Lovers do not count toward wolf parity.
  const factionHolders = (faction: 'VILLAGE' | 'WEREWOLF') => state.players.filter((player) =>
    player.status !== 'REMOVED' && player.team !== 'LOVERS' && player.currentFaction === faction);
  const village = factionHolders('VILLAGE');
  const wolves = factionHolders('WEREWOLF');
  const villageAlive = village.filter((player) => player.status === 'ALIVE').length;
  const wolvesAlive = wolves.filter((player) => player.status === 'ALIVE').length;

  const [first, second] = living;
  if (living.length === 2 && first && second && areLoversOnOwnTeam(first, second)) {
    satisfied.set('LOVERS', [first.id, second.id]);
  }
  if (wolvesAlive > 0 && wolvesAlive >= villageAlive) satisfied.set('WEREWOLF', wolves.map(({ id }) => id));
  if (wolvesAlive === 0 && villageAlive > 0) satisfied.set('VILLAGE', village.map(({ id }) => id));

  let winners: Winner[] = PRIORITY.flatMap((kind) => {
    const playerIds = satisfied.get(kind);
    return playerIds ? [{ kind, playerIds }] : [];
  });
  if (living.length === 0) winners = [];
  // v3.1 §8.3: Tanner's execution win is exclusive in either winner mode.
  if (winners[0]?.kind === 'TANNER' || state.settings.winnerMode === 'EXCLUSIVE') winners = winners.slice(0, 1);
  record(state, { kind: 'INTERNAL' }, 'VICTORY_CHECK', { checkpoint, winners });
  if (!winners.length && living.length > 0) return false;

  state.phase = 'GAME_END';
  state.deadline = null;
  state.victory = { checkpoint, winners };
  return true;
}
