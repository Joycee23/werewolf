import type {
  AbilityInput, Checkpoint, DeathReport, Faction, GameSettings, JudgmentChoice, PlayerId, PlayerStatus,
  NightCallRole, PrivateResult, PublicPhase, PublishedVote, RoleId, TimelineEvent, Winner,
} from '@masoi/shared';
import { reject } from './reject.js';

export type Phase = PublicPhase | 'DAWN' | 'NIGHT_DEATH_TRIGGERS' | 'DAY_DEATH_TRIGGERS' | 'GAME_END';
export interface RngState { seed: string; counter: number }

export interface PlayerState {
  id: PlayerId;
  seat: number;
  name: string;
  isBot: boolean;
  connected: boolean;
  status: PlayerStatus;
  baseRole: RoleId;
  effectiveRole: RoleId;
  baseFaction: Faction;
  currentFaction: Faction;
  roleState: {
    usesRemaining: Record<string, number>;
    flags: Record<string, boolean | number | string | null>;
  };
  privateResults: PrivateResult[];
  inCult: boolean;
  loverId: PlayerId | null;
  twinId: PlayerId | null;
  team: 'LOVERS' | null;
  doomed: boolean;
  revealedMayor: boolean;
  revealedRole?: RoleId;
  pendingRoleNotice?: { role: RoleId; faction: Faction; message: string };
  packStartsRound?: number;
}

export type DeathCause =
  | 'WOLF' | 'POISON' | 'VAMPIRE' | 'HUNTER' | 'LOVER' | 'HUNTER_VAMPIRE' | 'TOUGH_GUY'
  | 'VOTE' | 'JUDGMENT' | 'REMOVED';

export interface DeathEvent {
  victim: PlayerId;
  cause: DeathCause;
  source?: PlayerId;
  protectable: boolean;
}

export interface DeathPrompt {
  kind: 'HUNTER_SHOT';
  playerId: PlayerId;
}

export interface DeathResolution {
  period: 'NIGHT' | 'DAY';
  deaths: DeathEvent[];
  prompt: DeathPrompt | null;
}

export interface NoiseTask {
  retries?: number;
  playerId: PlayerId;
  left: number;
  operator: '+' | '-';
  right: number;
  answer: number;
  choices: number[];
  completed: boolean;
}

export interface NightDependency {
  key: string;
  message: string;
}

export interface NightStep {
  id: string;
  required: boolean;
  timeout?: 'SKIP';
  dependsOn?: NightDependency[];
  provides?: string;
}

export interface AbilityTask extends NightStep {
  playerId: PlayerId;
  status: 'PENDING' | 'DONE' | 'SKIPPED' | 'CANCELLED';
  input?: AbilityInput;
}

export interface PackSelection {
  playerId: PlayerId;
  target: PlayerId | null;
  confirmed: boolean;
  extraTargetIds?: PlayerId[];
  sacrificeCub?: boolean;
}

export interface NightState {
  noise: NoiseTask[];
  abilities: AbilityTask[];
  pack: { finalized: boolean; targets: PlayerId[]; selections: PackSelection[]; sacrificeId?: PlayerId };
  calls?: {
    order: NightCallRole[];
    index: number;
    callStartedAt: number;
    minEndsAt: number;
    empty: boolean;
  };
}

export interface Ballot<T> {
  voterId: PlayerId;
  selection?: T;
  locked: boolean;
}

export interface VoteState {
  stage: PublishedVote['stage'];
  candidates: PlayerId[];
  ballots: Ballot<PlayerId | null>[];
  judgment: { candidateId: PlayerId; ballots: Ballot<JudgmentChoice>[] }[];
  frozen: boolean;
  frozenWeights?: Record<PlayerId, number>;
}

export type Visibility =
  | { kind: 'PUBLIC' | 'INTERNAL' | 'HOST_ADMIN' }
  | { kind: 'PLAYER_PRIVATE' | 'ROLE_GROUP'; playerIds: PlayerId[] };

export interface GameEvent {
  visibility: Visibility;
  entry: TimelineEvent;
}

export interface GameState {
  gameId: string;
  now: number;
  phase: Phase;
  round: number;
  deadline: number | null;
  settings: GameSettings;
  rng: RngState;
  players: PlayerState[];
  readyIds: PlayerId[];
  night: NightState | null;
  vote: VoteState | null;
  deathQueue: DeathEvent[];
  /** D-28: linked deaths caused by host removal, applied at the next death resolution. */
  pendingLinkedDeaths?: DeathEvent[];
  resolution: DeathResolution | null;
  reports: DeathReport[];
  publishedVotes: PublishedVote[];
  victory: { checkpoint: Checkpoint; winners: Winner[] } | null;
  packBonusRound?: number;
  log: GameEvent[];
}

export function livingPlayers(state: GameState): PlayerState[] {
  return state.players.filter((player) => player.status === 'ALIVE');
}

export function isLiving(state: GameState, id: unknown): id is PlayerId {
  return state.players.some((player) => player.id === id && player.status === 'ALIVE');
}

export function record(
  state: GameState, visibility: Visibility, type: string, details: Record<string, unknown> = {},
): void {
  state.log.push({ visibility, entry: { ...details, type, at: state.now, round: state.round } });
}

export function privateResult(state: GameState, player: PlayerState, result: PrivateResult): void {
  player.privateResults.push(result);
  record(state, { kind: 'PLAYER_PRIVATE', playerIds: [player.id] }, result.type, result);
}

export function roleNotice(state: GameState, player: PlayerState, message: string): void {
  privateResult(state, player, { type: 'ROLE_NOTICE', round: state.round, message });
}

export function deadlineAt(state: GameState, seconds: number | null): number | null {
  if (seconds === null) return null;
  const deadline = state.now + seconds * 1000;
  if (!Number.isSafeInteger(deadline)) reject('INVALID_TIME', 'Thời điểm hết giờ không hợp lệ.');
  return deadline;
}
