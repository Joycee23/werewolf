import type {
  BallotView, JudgmentChoice, JudgmentView, PlayerCommand, PlayerId, PublishedVote, VotingView,
} from '@masoi/shared';
import { reject } from './reject.js';
import { RoleRegistry } from './roles/registry.js';
import type { Ballot, DeathEvent, GameState, PlayerState, VoteState } from './state.js';
import { deadlineAt, isLiving, livingPlayers, record } from './state.js';

type VoteCommand = Extract<PlayerCommand, {
  type: 'SELECT_VOTE' | 'SELECT_JUDGMENT' | 'LOCK_VOTE' | 'UNLOCK_VOTE';
}>;

function makeBallots<T>(state: GameState): Ballot<T>[] {
  return livingPlayers(state).map(({ id }) => ({ voterId: id, locked: false }));
}

export function startDiscussion(state: GameState): void {
  state.phase = 'DAY_DISCUSSION';
  state.deadline = deadlineAt(state, state.settings.discussionSeconds);
  record(state, { kind: 'PUBLIC' }, 'DISCUSSION_STARTED');
}

export function discussionReady(state: GameState): boolean {
  return state.settings.readyToVote
    && livingPlayers(state).filter(({ id }) => state.readyIds.includes(id)).length > livingPlayers(state).length / 2;
}

export function markReady(state: GameState, player: PlayerState): void {
  if (!state.settings.readyToVote) reject('FORBIDDEN', 'Tính năng sẵn sàng bỏ phiếu đang tắt.');
  if (state.readyIds.includes(player.id)) reject('ALREADY_COMPLETED', 'Bạn đã sẵn sàng bỏ phiếu.');
  state.readyIds.push(player.id);
  record(state, { kind: 'PUBLIC' }, 'PLAYER_READY', { playerId: player.id });
}

export function startVote(
  state: GameState, stage: VoteState['stage'],
  candidates = livingPlayers(state).map(({ id }) => id),
): void {
  state.phase = stage;
  state.deadline = deadlineAt(state, state.settings.votingSeconds);
  state.vote = {
    stage, candidates, frozen: false,
    ballots: stage === 'JUDGMENT' ? [] : makeBallots(state),
    judgment: stage === 'JUDGMENT' ? candidates.map((candidateId) => ({ candidateId, ballots: makeBallots(state) })) : [],
  };
  record(state, { kind: 'PUBLIC' }, 'VOTE_STARTED', { stage, candidates, deadline: state.deadline });
}

function canAbstain(state: GameState, player: PlayerState): boolean {
  return RoleRegistry[player.effectiveRole]?.vote?.canAbstain?.(player, state) ?? true;
}

function voteWeight(state: GameState, player: PlayerState): number {
  return state.vote?.frozenWeights?.[player.id]
    ?? RoleRegistry[player.effectiveRole]?.vote?.weight?.(player, state) ?? 1;
}

export function canChangeVote(state: GameState): boolean {
  return state.settings.ruleMode === 'V30' && state.settings.votingSeconds !== null && !state.vote!.frozen;
}

function isPending(state: GameState, ballot: Ballot<unknown>): boolean {
  const player = state.players.find(({ id }) => id === ballot.voterId);
  return !!player && player.status === 'ALIVE' && !ballot.locked
    && (!state.vote!.frozen || !canAbstain(state, player));
}

export function actOnVote(state: GameState, player: PlayerState, command: VoteCommand): void {
  const vote = state.vote!;
  const candidateId = 'candidateId' in command ? command.candidateId : undefined;
  const judgment = vote.stage === 'JUDGMENT';
  if ((judgment && command.type === 'SELECT_VOTE') || (!judgment && candidateId !== undefined)) {
    reject('INVALID_PHASE', 'Phiếu này không dành cho vòng hiện tại.');
  }

  const ballots = judgment ? vote.judgment.find((item) => item.candidateId === candidateId)?.ballots : vote.ballots;
  const ballot: Ballot<PlayerId | null> | undefined = ballots?.find(({ voterId }) => voterId === player.id);
  if (!ballot) reject('INVALID_TARGET', 'Không tìm thấy phiếu hợp lệ cho lựa chọn này.');

  if (command.type === 'UNLOCK_VOTE') {
    if (!canChangeVote(state) || !ballot.locked) reject('VOTE_LOCKED', 'Không thể mở khóa phiếu này.');
    ballot.locked = false;
  } else {
    if (!isPending(state, ballot)) reject('VOTE_LOCKED', 'Phiếu này đã được chốt.');
    if (command.type === 'SELECT_VOTE') {
      const { targetId } = command;
      if (targetId === null ? !canAbstain(state, player) : !vote.candidates.includes(targetId) || !isLiving(state, targetId)) {
        reject('INVALID_TARGET', 'Hãy chọn một mục tiêu bỏ phiếu hợp lệ.');
      }
      ballot.selection = targetId;
    } else if (command.type === 'SELECT_JUDGMENT') {
      if (command.choice !== 'DEATH' && command.choice !== 'LIFE') {
        reject('INVALID_COMMAND', 'Hãy chọn Xử tử hoặc Tha.');
      }
      ballot.selection = command.choice;
    } else {
      if (ballot.selection === undefined) reject('VOTE_NOT_SELECTED', 'Hãy chọn trước khi chốt phiếu.');
      ballot.locked = true;
    }
  }
  record(state, { kind: 'INTERNAL' }, command.type, {
    playerId: player.id, ...(candidateId !== undefined ? { candidateId } : {}),
    ...(ballot.selection !== undefined ? { selection: ballot.selection } : {}),
  });
}

function voteBallots(vote: VoteState): Ballot<unknown>[] {
  return vote.stage === 'JUDGMENT' ? vote.judgment.flatMap(({ ballots }) => ballots) : vote.ballots;
}

export function votePendingPlayers(state: GameState): PlayerState[] {
  const pending = new Set(voteBallots(state.vote!).filter((ballot) => isPending(state, ballot)).map(({ voterId }) => voterId));
  return livingPlayers(state).filter(({ id }) => pending.has(id));
}

export function voteIsComplete(state: GameState): boolean {
  const vote = state.vote!;
  if (vote.candidates.length === 0) return true;
  // Keep timed V30 ballots open for changes throughout their full voting window.
  if (canChangeVote(state)) return false;
  return votePendingPlayers(state).length === 0;
}

export function expireVote(state: GameState): void {
  state.vote!.frozen = true;
  state.vote!.frozenWeights = Object.fromEntries(livingPlayers(state).map((player) => [player.id, voteWeight(state, player)]));
  state.deadline = null;
  record(state, { kind: 'PUBLIC' }, 'VOTE_TIMED_OUT', { stage: state.vote!.stage });
}

export function updateVoteAfterRemoval(state: GameState, player: PlayerState): void {
  const vote = state.vote!;
  vote.candidates = vote.candidates.filter((id) => id !== player.id);
  vote.ballots = vote.ballots.filter(({ voterId }) => voterId !== player.id);
  for (const ballot of vote.ballots) {
    if (ballot.selection !== player.id) continue;
    const voter = state.players.find(({ id }) => id === ballot.voterId)!;
    if (ballot.locked && canAbstain(state, voter)) {
      // Removal invalidates the target but preserves the lock as an abstention.
      ballot.selection = null;
    } else {
      delete ballot.selection;
      ballot.locked = false;
    }
    record(state, { kind: 'INTERNAL' }, 'VOTE_TARGET_REMOVED', { playerId: ballot.voterId, targetId: player.id });
  }
  vote.judgment = vote.judgment.filter(({ candidateId }) => candidateId !== player.id);
  for (const entry of vote.judgment) entry.ballots = entry.ballots.filter(({ voterId }) => voterId !== player.id);
}

function publishVote(state: GameState, stage: VoteState['stage'], ballots: PublishedVote['ballots']): void {
  const published = { round: state.round, stage, ballots };
  state.publishedVotes.push(published);
  record(state, { kind: 'PUBLIC' }, 'VOTE_PUBLISHED', { vote: published });
}

function tallyMainVote(state: GameState, vote: VoteState): PlayerId[] {
  const counts = new Map<PlayerId, number>();
  const ballots = livingPlayers(state).map((player) => {
    const ballot = vote.ballots.find(({ voterId }) => voterId === player.id)!;
    const weight = voteWeight(state, player);
    const selection = ballot.locked ? ballot.selection ?? null : null;
    if (selection !== null) counts.set(selection, (counts.get(selection) ?? 0) + weight);
    return { voterId: ballot.voterId, selection, weight };
  });
  publishVote(state, vote.stage, ballots);
  const high = Math.max(0, ...counts.values());
  return vote.candidates.filter((id) => counts.get(id) === high);
}

function tallyJudgment(state: GameState, vote: VoteState): PlayerId[] {
  const published: PublishedVote['ballots'] = [];
  const living = livingPlayers(state);
  const executions = vote.judgment.filter(({ candidateId, ballots }) => {
    let margin = 0;
    for (const player of living) {
      const ballot = ballots.find(({ voterId }) => voterId === player.id)!;
      const weight = voteWeight(state, player);
      const selection = ballot.locked ? ballot.selection ?? null : null;
      if (selection === 'DEATH') margin += weight;
      if (selection === 'LIFE') margin -= weight;
      published.push({ voterId: player.id, selection, weight, candidateId });
    }
    return margin > 0 || (margin === 0 && state.settings.judgmentTieRule === 'ALL_DIE');
  });
  publishVote(state, vote.stage, published);
  return executions.map(({ candidateId }) => candidateId);
}

export function resolveVote(state: GameState): DeathEvent[] | null {
  const vote = state.vote!;
  let execution = vote.stage === 'JUDGMENT' ? tallyJudgment(state, vote) : tallyMainVote(state, vote);
  if (vote.stage !== 'JUDGMENT') {
    if (state.settings.ruleMode === 'V31') {
      // D-27: exactly one revote, restricted to the tied candidates.
      if (execution.length > 1 && vote.stage === 'VOTING') {
        startVote(state, 'REVOTE', execution);
        return null;
      }
      if (execution.length > 1) execution = [];
    } else if (state.settings.judgment && execution.length > 0) {
      startVote(state, 'JUDGMENT', execution);
      return null;
    } else if (execution.length > 1 && state.settings.tieRule === 'ALL_LIVE') {
      execution = [];
    }
  }

  const cancelled = livingPlayers(state).some((player) =>
    execution.includes(player.id) && RoleRegistry[player.effectiveRole]?.vote?.cancelExecution?.(player, state));
  if (cancelled) return [];
  const cause = vote.stage === 'JUDGMENT' ? 'JUDGMENT' : 'VOTE';
  return execution.map((victim) => ({ victim, cause, protectable: false }));
}

export function votingView(state: GameState, player: PlayerState): VotingView | JudgmentView {
  const vote = state.vote!;
  const ballotView = <T>(ballot: Ballot<T>): BallotView<T> => ({
    ...(ballot.selection !== undefined ? { selection: ballot.selection } : {}),
    locked: ballot.locked || !isPending(state, ballot),
    canUnlock: ballot.locked && canChangeVote(state),
  });
  if (vote.stage === 'JUDGMENT') {
    return {
      kind: 'JUDGMENT', candidates: vote.judgment.map(({ candidateId, ballots }) => ({
        candidateId, ballot: ballotView(ballots.find(({ voterId }) => voterId === player.id)!),
      })),
    };
  }
  return {
    kind: 'VOTE', candidates: [...vote.candidates], canAbstain: canAbstain(state, player),
    ballot: ballotView(vote.ballots.find(({ voterId }) => voterId === player.id)!),
  };
}
