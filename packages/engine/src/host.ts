import { answerDeathPrompt } from './death.js';
import { updateNightAfterRemoval } from './night.js';
import { reject } from './reject.js';
import type { GameState } from './state.js';
import { record } from './state.js';
import { updateVoteAfterRemoval } from './vote.js';

export function removePlayer(state: GameState, playerId: string): void {
  const player = state.players.find(({ id }) => id === playerId);
  if (!player) reject('UNKNOWN_PLAYER', 'Không tìm thấy người chơi.');
  const ownsPrompt = state.resolution?.prompt?.playerId === playerId;
  if (player.status !== 'ALIVE' && !ownsPrompt) reject('NOT_ALIVE', 'Người chơi này không thể bị loại.');
  // D-28: removal triggers no death effects except the Lover link (owner decision 2026-12-10).
  player.status = 'REMOVED';
  const partner = state.players.find(({ id }) => id === player.loverId);
  if (partner?.status === 'ALIVE') {
    state.pendingLinkedDeaths = [...(state.pendingLinkedDeaths ?? []),
      { victim: partner.id, cause: 'LOVER', source: player.id, protectable: false }];
  }
  delete player.revealedRole;
  state.readyIds = state.readyIds.filter((id) => id !== playerId);
  record(state, { kind: 'PUBLIC' }, 'PLAYER_REMOVED', { playerId });
  if (state.phase === 'NIGHT') updateNightAfterRemoval(state, player);
  if (state.phase === 'VOTING' || state.phase === 'REVOTE' || state.phase === 'JUDGMENT') {
    updateVoteAfterRemoval(state, player);
  }
  if (state.resolution?.prompt && (ownsPrompt || !state.players.some(({ status }) => status === 'ALIVE'))) {
    const { playerId: promptOwner } = state.resolution.prompt;
    record(state, { kind: 'INTERNAL' }, 'DEATH_PROMPT_CANCELLED', { playerId: promptOwner });
    // Decline the shot while completing automatic effects of the confirmed death.
    answerDeathPrompt(state, promptOwner, null);
  }
}

export function setConnected(state: GameState, playerId: string, connected: boolean): void {
  const player = state.players.find(({ id }) => id === playerId);
  if (!player) reject('UNKNOWN_PLAYER', 'Không tìm thấy người chơi.');
  if (typeof connected !== 'boolean') reject('INVALID_COMMAND', 'Trạng thái kết nối không hợp lệ.');
  player.connected = connected;
  record(state, { kind: 'HOST_ADMIN' }, 'CONNECTION_CHANGED', { playerId, connected });
}
