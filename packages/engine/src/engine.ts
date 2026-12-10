import type { Command, RejectCode } from '@masoi/shared';
import { answerDeathPrompt, beginDeathResolution, publishDeaths } from './death.js';
import { removePlayer, setConnected } from './host.js';
import {
  actOnAbility, advanceNight, currentCallRole, deliverNightResults, expireNight, refreshNightTasks, resolveNightAttacks,
  startNight,
} from './night.js';
import { answerNoise } from './noise.js';
import { reject, RuleRejection } from './reject.js';
import { RoleRegistry } from './roles/registry.js';
import { actForPack } from './roles/werewolf.js';
import type { CreateGameInput } from './setup.js';
import { setupGame } from './setup.js';
import type { GameEvent, GameState, Phase } from './state.js';
import { record } from './state.js';
import { checkVictory } from './victory.js';
import { actOnVote, discussionReady, expireVote, markReady, resolveVote, startDiscussion, startVote, voteIsComplete } from './vote.js';

export type EngineResult =
  | { ok: true; state: GameState; events: GameEvent[] }
  | { ok: false; error: RejectCode; message: string };

export interface EngineContext { now: number }

export function createGame(input: CreateGameInput): EngineResult {
  return result(() => {
    validateTime(input.now);
    const state = setupGame(input);
    startNight(state);
    return state;
  });
}

export function applyCommand(previous: GameState, command: Command, { now }: EngineContext): EngineResult {
  return result(() => {
    validateTime(now, previous.now);
    if (!command || typeof command !== 'object') reject('INVALID_COMMAND', 'Lệnh không hợp lệ.');
    if (previous.phase === 'GAME_END') reject('INVALID_PHASE', 'Trận đấu đã kết thúc.');
    if (previous.deadline !== null && now >= previous.deadline) {
      reject('DEADLINE_PASSED', 'Thời gian đã hết.');
    }
    const state = structuredClone(previous);
    state.now = now;
    dispatch(state, command);
    advance(state);
    return state;
  }, previous.log.length);
}

export function tick(previous: GameState, { now }: EngineContext): EngineResult {
  return result(() => {
    validateTime(now, previous.now);
    const state = structuredClone(previous);
    const next = pendingDeadline(state);
    if (next === null || now < next) return state;
    state.now = now;
    switch (state.phase) {
      case 'NIGHT':
        if (state.deadline !== null && now >= state.deadline) expireNight(state);
        break;
      case 'NIGHT_DEATH_TRIGGERS':
      case 'DAY_DEATH_TRIGGERS':
        answerDeathPrompt(state, state.resolution!.prompt!.playerId, null);
        break;
      case 'DAY_DISCUSSION': startVote(state, 'VOTING'); break;
      case 'VOTING':
      case 'REVOTE':
      case 'JUDGMENT': expireVote(state); break;
    }
    advance(state);
    return state;
  }, previous.log.length);
}

export function pendingDeadline(state: GameState): number | null {
  const minimum = state.phase === 'NIGHT' ? state.night?.calls?.minEndsAt : undefined;
  if (minimum !== undefined && state.now < minimum) return minimum;
  return state.deadline;
}

function result(operation: () => GameState, previousEvents = 0): EngineResult {
  try {
    const state = operation();
    return { ok: true, state, events: state.log.slice(previousEvents) };
  } catch (error) {
    if (!(error instanceof RuleRejection)) throw error;
    return { ok: false, error: error.code, message: error.message };
  }
}

function validateTime(now: number, last = 0): void {
  if (!Number.isSafeInteger(now) || now < last) {
    reject('INVALID_TIME', 'Thời điểm xử lý không hợp lệ.');
  }
}

function requirePhase(state: GameState, ...phases: Phase[]): void {
  if (!phases.includes(state.phase)) reject('INVALID_PHASE', 'Không thể thực hiện thao tác này ở giai đoạn hiện tại.');
}

function dispatch(state: GameState, command: Command): void {
  switch (command.type) {
    case 'START_VOTING':
    case 'REMOVE_PLAYER':
    case 'SET_CONNECTED':
      if (command.actorId !== 'HOST') reject('FORBIDDEN', 'Chỉ chủ phòng có quyền thực hiện thao tác này.');
      if (command.type === 'REMOVE_PLAYER') return removePlayer(state, command.playerId);
      if (command.type === 'SET_CONNECTED') return setConnected(state, command.playerId, command.connected);
      requirePhase(state, 'DAY_DISCUSSION');
      record(state, { kind: 'PUBLIC' }, 'HOST_STARTED_VOTING');
      return startVote(state, 'VOTING');
  }

  const player = state.players.find(({ id }) => id === command.actorId);
  if (!player) reject('UNKNOWN_PLAYER', 'Không tìm thấy người chơi.');
  if (command.type === 'HUNTER_SHOT') {
    requirePhase(state, 'NIGHT_DEATH_TRIGGERS', 'DAY_DEATH_TRIGGERS');
    return answerDeathPrompt(state, player.id, command.targetId);
  }
  if (player.status !== 'ALIVE') reject('NOT_ALIVE', 'Bạn đã rời cuộc chơi.');
  switch (command.type) {
    case 'ANSWER_NOISE':
      requirePhase(state, 'NIGHT');
      if (state.night!.calls) reject('FORBIDDEN', 'Chế độ chơi online không có bài tính ban đêm.');
      return answerNoise(state, player.id, command.answer);
    case 'WOLF_PICK':
    case 'WOLF_CONFIRM':
      requirePhase(state, 'NIGHT');
      if (state.night!.calls && currentCallRole(state) !== 'WEREWOLF') {
        reject('INVALID_PHASE', 'Chưa đến lượt gọi của bầy Sói.');
      }
      actForPack(state, player, command);
      return refreshNightTasks(state);
    case 'USE_ABILITY':
    case 'SKIP_ABILITY':
      requirePhase(state, 'NIGHT');
      return actOnAbility(state, player, command);
    case 'READY_TO_VOTE':
      requirePhase(state, 'DAY_DISCUSSION');
      return markReady(state, player);
    case 'SELECT_VOTE':
    case 'SELECT_JUDGMENT':
    case 'LOCK_VOTE':
    case 'UNLOCK_VOTE':
      requirePhase(state, 'VOTING', 'REVOTE', 'JUDGMENT');
      return actOnVote(state, player, command);
    case 'REVEAL_ROLE': {
      requirePhase(state, 'DAY_DISCUSSION', 'VOTING');
      const reveal = RoleRegistry[player.effectiveRole]?.vote?.reveal;
      if (!reveal) reject('FORBIDDEN', 'Bạn không có quyền công khai vai trò.');
      return reveal(player, state);
    }
    default: reject('INVALID_COMMAND', 'Lệnh không hợp lệ.');
  }
}

function finishResolution(state: GameState): void {
  const resolution = state.resolution!;
  if (resolution.prompt) return;
  const nightEnded = resolution.period === 'NIGHT';
  if (nightEnded) {
    state.phase = 'DAWN';
    deliverNightResults(state);
  }

  const ended = checkVictory(state, nightEnded ? 'A' : 'B');
  if (nightEnded) record(state, { kind: 'PUBLIC' }, 'DAWN');
  publishDeaths(state);
  if (ended) {
    record(state, { kind: 'PUBLIC' }, 'GAME_ENDED', { ...state.victory! });
  } else if (nightEnded) {
    startDiscussion(state);
  } else {
    startNight(state);
  }
}

function advance(state: GameState): void {
  switch (state.phase) {
    case 'NIGHT':
      if (!advanceNight(state)) return;
      beginDeathResolution(state, 'NIGHT', resolveNightAttacks(state));
      return finishResolution(state);
    case 'DAY_DISCUSSION':
      if (discussionReady(state)) startVote(state, 'VOTING');
      return;
    case 'VOTING':
    case 'REVOTE':
    case 'JUDGMENT': {
      if (!voteIsComplete(state)) return;
      const deaths = resolveVote(state);
      if (!deaths) return;
      beginDeathResolution(state, 'DAY', deaths);
      return finishResolution(state);
    }
    case 'NIGHT_DEATH_TRIGGERS':
    case 'DAY_DEATH_TRIGGERS':
      return finishResolution(state);
  }
}
