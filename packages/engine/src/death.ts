import type { PublicDeath } from '@masoi/shared';
import { reject } from './reject.js';
import { enqueueLoverDeath } from './relationships.js';
import { RoleRegistry } from './roles/registry.js';
import type { DeathEvent, GameState } from './state.js';
import { deadlineAt, isLiving, livingPlayers, record } from './state.js';

export function beginDeathResolution(
  state: GameState, period: 'NIGHT' | 'DAY', deaths: DeathEvent[],
): void {
  state.deadline = null;
  state.resolution = { period, deaths: [], prompt: null };
  // D-28: a Lover removed by the host takes the partner down at the next resolution point.
  state.deathQueue.push(...(state.pendingLinkedDeaths ?? []), ...deaths);
  state.pendingLinkedDeaths = [];
  drainDeathQueue(state);
}

export function drainDeathQueue(state: GameState): void {
  const resolution = state.resolution!;
  while (resolution.prompt === null && state.deathQueue.length > 0) {
    const death = state.deathQueue.shift()!;
    const victim = state.players.find((player) => player.id === death.victim);
    if (!victim || victim.status !== 'ALIVE') continue;
    victim.status = 'DEAD';
    resolution.deaths.push(death);
    record(state, { kind: 'INTERNAL' }, 'DEATH', { victimId: death.victim, death });

    enqueueLoverDeath(state, victim);
    for (const player of livingPlayers(state)) {
      RoleRegistry[player.effectiveRole]?.onAnyDeath?.(state, player, death);
    }
    const prompt = RoleRegistry[victim.effectiveRole]?.onDeath?.(state, victim, death);
    if (prompt && livingPlayers(state).length > 0) {
      resolution.prompt = prompt;
      state.phase = resolution.period === 'NIGHT' ? 'NIGHT_DEATH_TRIGGERS' : 'DAY_DEATH_TRIGGERS';
      // D-12: a V31 prompt times out as a decline.
      // TODO(rules): Confirm a fresh response window when the triggering phase already timed out.
      const seconds = resolution.period === 'NIGHT' ? state.settings.nightTimeoutSeconds : state.settings.votingSeconds;
      state.deadline = state.settings.ruleMode === 'V31' ? deadlineAt(state, seconds) : null;
      record(state, { kind: 'PLAYER_PRIVATE', playerIds: [victim.id] }, 'DEATH_PROMPT', { prompt: prompt.kind });
    }
  }
}

export function answerDeathPrompt(state: GameState, playerId: string, targetId: string | null): void {
  if (state.resolution?.prompt?.playerId !== playerId) reject('FORBIDDEN', 'Bạn không có quyền chọn mục tiêu lúc này.');
  if (targetId !== null && !isLiving(state, targetId)) reject('INVALID_TARGET', 'Hãy chọn một người còn sống.');
  const player = state.players.find(({ id }) => id === playerId)!;
  RoleRegistry[player.effectiveRole]?.resolveDeathPrompt?.(state, player, targetId);
  record(state, { kind: 'PLAYER_PRIVATE', playerIds: [player.id] }, 'DEATH_PROMPT_ANSWERED', { targetId });
  state.resolution.prompt = null;
  state.deadline = null;
  drainDeathQueue(state);
}

export function deathPromptTargets(state: GameState): string[] {
  return livingPlayers(state).map(({ id }) => id);
}

export function publishDeaths(state: GameState): void {
  const resolution = state.resolution!;
  const deaths: PublicDeath[] = [];
  for (const death of resolution.deaths) {
    const player = state.players.find(({ id }) => id === death.victim)!;
    if (player.status === 'REMOVED') continue;
    if (state.settings.deathReveal === 'REVEAL') player.revealedRole = player.effectiveRole;
    deaths.push({ playerId: player.id, ...(player.revealedRole ? { revealedRole: player.revealedRole } : {}) });
  }
  const report = { round: state.round, period: resolution.period, deaths };
  state.reports.push(report);
  record(state, { kind: 'PUBLIC' }, 'DEATH_REPORT', { report });
}
