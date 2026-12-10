import type {
  AbilityInput, Checkpoint, DeathReport, Faction, GameSettings, JudgmentChoice, PlayerId, PlayerStatus,
  PrivateResult, PublicPhase, PublishedVote, RoleId, TimelineEvent, Winner,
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
}

export interface NightState {
  noise: NoiseTask[];
  abilities: AbilityTask[];
  pack: { finalized: boolean; targets: PlayerId[]; selections: PackSelection[] };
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
  resolution: DeathResolution | null;
  reports: DeathReport[];
  publishedVotes: PublishedVote[];
  victory: { checkpoint: Checkpoint; winners: Winner[] } | null;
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

export function deadlineAt(state: GameState, seconds: number | null): number | null {
  if (seconds === null) return null;
  const deadline = state.now + seconds * 1000;
  if (!Number.isSafeInteger(deadline)) reject('INVALID_TIME', 'Thời điểm hết giờ không hợp lệ.');
  return deadline;
}
