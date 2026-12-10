import { viewFor } from '@masoi/engine';
import { isIceServers } from '@masoi/shared';
import type { IceServer, PlayerId, VoiceChannel } from '@masoi/shared';
import type { RoomData } from './store.js';

export function iceServersFromEnv(raw = process.env.ICE_SERVERS): IceServer[] {
  if (raw === undefined) return [{ urls: 'stun:stun.l.google.com:19302' }];
  let servers: unknown;
  try { servers = JSON.parse(raw); } catch { /* Report the configuration error without the credentials. */ }
  if (!isIceServers(servers)) throw new Error('ICE_SERVERS phải là một mảng JSON gồm các máy chủ STUN hoặc TURN hợp lệ.');
  return servers;
}

export function voiceChannelFor({ meta, state }: RoomData, playerId: PlayerId): VoiceChannel | null {
  const seat = meta.seats.find(({ id }) => id === playerId);
  if (!seat || seat.isBot || seat.disconnectedAt !== null || !(state?.settings ?? meta.settings).voiceEnabled) return null;
  if (!state) return 'LOBBY';
  if (state.phase === 'GAME_END') return 'END';
  if (state.phase === 'NIGHT') {
    if (state.settings.playMode !== 'ONLINE') return null;
    const view = viewFor(state, playerId);
    return view.kind === 'PLAYER' && view.currentCall?.role === 'WEREWOLF' && view.wolfTeammates !== undefined ? 'WOLF' : null;
  }
  if (state.phase === 'DAY_DISCUSSION' || state.phase === 'VOTING' || state.phase === 'REVOTE' || state.phase === 'JUDGMENT') {
    return state.players.some(({ id, status }) => id === playerId && status === 'ALIVE') ? 'DAY' : null;
  }
  return null;
}
