import type {
  LivingView, PlayerView, PublicPhase, PublicSeat, TimelineEvent, ViewerId,
} from '@masoi/shared';
import { deathPromptTargets } from './death.js';
import { currentNightCall, nightPendingPlayers, nightStepsFor } from './night.js';
import { RoleRegistry } from './roles/registry.js';
import { isPackMember } from './roles/werewolf.js';
import type { GameState, PlayerState } from './state.js';
import { livingPlayers } from './state.js';
import { votePendingPlayers, votingView } from './vote.js';

function publicSeat(player: PlayerState): Omit<PublicSeat, 'revealedRole'> {
  const { id, seat, name, status } = player;
  return { id, seat, name, status };
}

function presentationPhase(state: GameState): PublicPhase {
  switch (state.phase) {
    case 'DAWN':
    case 'NIGHT_DEATH_TRIGGERS': return 'NIGHT';
    case 'DAY_DEATH_TRIGGERS': return state.vote!.stage;
    case 'GAME_END': throw new Error('An ended game has a dedicated view');
    default: return state.phase;
  }
}

function presentDeadline(state: GameState): number | null {
  return state.resolution?.prompt ? null : state.deadline;
}

function currentTask(
  state: GameState, player: PlayerState, call?: LivingView['currentCall'],
): LivingView['currentTask'] {
  switch (state.phase) {
    case 'NIGHT': {
      if (call) {
        const steps = nightStepsFor(state, player);
        if ((call.role === 'TWINS' && player.twinId) || steps.some(({ kind }) => kind !== 'DONE')) {
          return { kind: 'NIGHT', steps };
        }
        return { kind: 'SLEEPING', caption: call.caption };
      }
      const { left, operator, right, choices, completed, retries } = state.night!.noise
        .find(({ playerId }) => playerId === player.id)!;
      return { kind: 'NIGHT', noise: { left, operator, right, choices, completed, retries: retries ?? 0 },
        steps: nightStepsFor(state, player) };
    }
    case 'NIGHT_DEATH_TRIGGERS':
      if (state.settings.playMode === 'ONLINE') return { kind: 'SLEEPING', caption: 'Đang tổng hợp kết quả.' };
      return { kind: 'WAITING', message: 'Đang tổng hợp kết quả.' };
    case 'DAY_DISCUSSION':
      return { kind: 'DISCUSSION', canReady: state.settings.readyToVote, ready: state.readyIds.includes(player.id),
        readyCount: livingPlayers(state).filter(({ id }) => state.readyIds.includes(id)).length };
    case 'VOTING':
    case 'REVOTE':
    case 'JUDGMENT': return votingView(state, player);
    default: return { kind: 'WAITING', message: 'Đang tổng hợp kết quả.' };
  }
}

function pendingPlayers(state: GameState): PlayerState[] {
  switch (state.phase) {
    case 'NIGHT': return nightPendingPlayers(state);
    case 'VOTING':
    case 'REVOTE':
    case 'JUDGMENT': return votePendingPlayers(state);
    case 'NIGHT_DEATH_TRIGGERS':
    case 'DAY_DEATH_TRIGGERS': return state.players.filter(({ id }) => state.resolution?.prompt?.playerId === id);
    default: return [];
  }
}

export function viewFor(state: GameState, viewer: ViewerId): PlayerView {
  return structuredClone(projectView(state, viewer));
}

function historyFor(state: GameState, viewer: ViewerId): TimelineEvent[] {
  const history: TimelineEvent[] = [];
  for (const { entry, visibility } of state.log) {
    if ((entry.type === 'DEATH' && entry.victimId === viewer)
      || (entry.type === 'PLAYER_REMOVED' && entry.playerId === viewer)) break;
    if (visibility.kind === 'PUBLIC'
      || ((visibility.kind === 'PLAYER_PRIVATE' || visibility.kind === 'ROLE_GROUP')
        && visibility.playerIds.includes(viewer))) {
      history.push(entry);
    }
  }
  return history;
}

function projectView(state: GameState, viewer: ViewerId): PlayerView {
  const player = state.players.find(({ id }) => id === viewer);
  if (viewer !== 'HOST' && !player) return { kind: 'DEAD_SCREEN' };
  const { gameId, round } = state;
  if (state.victory) {
    const { checkpoint, winners } = state.victory;
    return {
      kind: 'GAME_END', gameId, round, checkpoint, winners,
      roles: state.players.map((seat) => ({
        ...publicSeat(seat),
        baseRole: seat.id === viewer && RoleRegistry[seat.baseRole]?.hideBaseRoleFromSelf ? seat.effectiveRole : seat.baseRole,
        effectiveRole: seat.effectiveRole, currentFaction: seat.currentFaction,
      })),
      ...(state.settings.showHistory ? { history: historyFor(state, viewer) } : {}),
    };
  }

  const phase = presentationPhase(state);
  const deadline = presentDeadline(state);
  const online = state.settings.playMode === 'ONLINE';
  if (viewer === 'HOST') {
    return {
      kind: 'HOST', gameId, round, phase, settings: state.settings,
      deadline: phase === 'VOTING' || phase === 'REVOTE' || phase === 'JUDGMENT' ? deadline : null,
      seats: state.players.map(publicSeat),
      disconnectedPlayerIds: state.players.filter(({ connected }) => !connected).map(({ id }) => id),
      pendingPlayerIds: online && state.phase === 'NIGHT' ? [] : pendingPlayers(state).map(({ id }) => id),
      ...(online && state.phase === 'NIGHT' ? { nightStatus: 'Đang chờ lượt gọi' } : {}),
    };
  }

  if (!player || player.status !== 'ALIVE') {
    if (state.resolution?.prompt?.playerId === viewer) {
      const targets = deathPromptTargets(state);
      const targetNames = Object.fromEntries(state.players.filter(({ id }) => targets.includes(id))
        .map(({ id, name }) => [id, name]));
      return { kind: 'DEAD_SCREEN', shot: { targets, deadline: state.deadline, targetNames } };
    }
    return { kind: 'DEAD_SCREEN' };
  }

  const role = player.pendingRoleNotice?.role ?? player.effectiveRole;
  const definition = RoleRegistry[role];
  const call = currentNightCall(state);
  const twinCall = state.night?.calls?.order.indexOf('TWINS') ?? -1;
  const canSeeTwin = !online || twinCall === -1 || state.night!.calls!.index >= twinCall;
  return {
    kind: 'PLAYER', gameId, round, phase, deadline,
    ...(online ? { playMode: 'ONLINE' } : {}),
    ...(call ? { currentCall: call } : {}),
    self: { id: player.id, role, faction: player.pendingRoleNotice?.faction ?? player.currentFaction },
    seats: state.players.map((seat) => ({
      ...publicSeat(seat), ...(!seat.connected ? { connected: false } : {}),
      ...(seat.revealedRole !== undefined ? { revealedRole: seat.revealedRole } : {}),
    })),
    chatEnabled: state.settings.chatEnabled,
    voteStyle: state.settings.ruleMode === 'V30' && state.settings.votingSeconds !== null
      ? 'LOCK_UNLOCK' : 'PERMANENT',
    reports: state.reports,
    votes: state.publishedVotes,
    privateResults: player.privateResults,
    ...(isPackMember(state, player) && (!online || call?.role === 'WEREWOLF') ? {
      wolfTeammates: livingPlayers(state).filter((other) => isPackMember(state, other) && other.id !== viewer).map(({ id }) => id),
    } : {}),
    ...(player.loverId !== null ? { loverId: player.loverId } : {}),
    ...(player.twinId !== null && canSeeTwin ? { twinId: player.twinId } : {}),
    ...(definition?.roleWarning ? { roleWarning: { tone: 'RED', message: definition.roleWarning } } : {}),
    ...(definition?.vote?.canReveal?.(player, state) ? { canRevealRole: true } : {}),
    currentTask: currentTask(state, player, call),
  };
}
