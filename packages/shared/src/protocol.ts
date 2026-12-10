import type { Faction, RoleId } from './roles.js';
import type { GameSettings } from './settings.js';

export type PlayerId = string;
export type ViewerId = PlayerId | 'HOST';
export type PlayerStatus = 'ALIVE' | 'DEAD' | 'REMOVED';
export type JudgmentChoice = 'DEATH' | 'LIFE';
export type Checkpoint = 'A' | 'B';
export type WinnerKind = 'TANNER' | 'LOVERS' | 'VAMPIRE' | 'CULT' | 'WEREWOLF' | 'VILLAGE';
export type PublicPhase = 'NIGHT' | 'DAY_DISCUSSION' | 'VOTING' | 'REVOTE' | 'JUDGMENT';

export interface SeatInput {
  id: PlayerId;
  name: string;
  isBot?: boolean;
  connected?: boolean;
}

export interface AbilityInput {
  targetId?: PlayerId;
  heal?: { targetId?: PlayerId };
  poisonTargetId?: PlayerId;
}

export type PlayerCommand =
  | { type: 'ANSWER_NOISE'; answer: number }
  | { type: 'WOLF_PICK'; targetId: PlayerId }
  | { type: 'WOLF_CONFIRM' }
  | { type: 'USE_ABILITY'; stepId: string; input: AbilityInput }
  | { type: 'SKIP_ABILITY'; stepId: string }
  | { type: 'HUNTER_SHOT'; targetId: PlayerId | null }
  | { type: 'READY_TO_VOTE' }
  | { type: 'SELECT_VOTE'; targetId: PlayerId | null }
  | { type: 'SELECT_JUDGMENT'; candidateId: PlayerId; choice: JudgmentChoice }
  | { type: 'LOCK_VOTE'; candidateId?: PlayerId }
  | { type: 'UNLOCK_VOTE'; candidateId?: PlayerId }
  | { type: 'REVEAL_ROLE' };

export type HostCommand =
  | { type: 'START_VOTING' }
  | { type: 'REMOVE_PLAYER'; playerId: PlayerId }
  | { type: 'SET_CONNECTED'; playerId: PlayerId; connected: boolean };

// The server attaches the authenticated actor; clients submit the command payload alone.
export type Command = (PlayerCommand | HostCommand) & { actorId: ViewerId };
export type ClientMessage = { type: 'COMMAND'; command: PlayerCommand | HostCommand };
export type ServerMessage = { type: 'VIEW'; view: PlayerView } | { type: 'REJECTED'; error: RejectCode; message: string };

export type RejectCode =
  | 'INVALID_SETUP' | 'UNIMPLEMENTED_ROLE' | 'INVALID_TIME' | 'DEADLINE_PASSED'
  | 'INVALID_COMMAND' | 'INVALID_PHASE' | 'FORBIDDEN' | 'UNKNOWN_PLAYER'
  | 'NOT_ALIVE' | 'INVALID_TARGET' | 'ALREADY_COMPLETED' | 'DEPENDENCY_PENDING'
  | 'REQUIRED_ACTION' | 'NO_USES' | 'VOTE_LOCKED' | 'VOTE_NOT_SELECTED';

export interface PublicSeat {
  id: PlayerId;
  seat: number;
  name: string;
  status: PlayerStatus;
  revealedRole?: RoleId;
}

export interface PublicDeath {
  playerId: PlayerId;
  revealedRole?: RoleId;
}

export interface DeathReport {
  round: number;
  period: 'NIGHT' | 'DAY';
  deaths: PublicDeath[];
}

export interface Winner {
  kind: WinnerKind;
  playerIds: PlayerId[];
}

export interface TimelineEvent {
  type: string;
  at: number;
  round: number;
  [key: string]: unknown;
}

export interface PrivateResult {
  type: 'SEER_RESULT';
  round: number;
  targetId: PlayerId;
  result: 'WEREWOLF' | 'VAMPIRE' | 'NEITHER';
}

export interface NoiseView {
  left: number;
  operator: '+' | '-';
  right: number;
  choices: number[];
  completed: boolean;
}

export type NightStepView =
  | { id: string; kind: 'WAITING'; waitingFor: string; message: string }
  | { id: string; kind: 'DONE' }
  | { id: string; kind: 'WOLF_TARGET'; targets: PlayerId[]; selected: PlayerId | null; confirmed: boolean }
  | { id: string; kind: 'SEER' | 'BODYGUARD'; targets: PlayerId[]; optional: boolean }
  | {
    id: string;
    kind: 'WITCH';
    optional: boolean;
    healRemaining: number;
    poisonRemaining: number;
    wolfTargets?: PlayerId[];
    poisonTargets: PlayerId[];
  };

export interface BallotView<T> {
  selection?: T;
  locked: boolean;
  canUnlock: boolean;
}

export interface VotingView {
  kind: 'VOTE';
  candidates: PlayerId[];
  canAbstain: boolean;
  ballot: BallotView<PlayerId | null>;
}

export interface JudgmentView {
  kind: 'JUDGMENT';
  candidates: { candidateId: PlayerId; ballot: BallotView<JudgmentChoice> }[];
}

export interface PublishedVote {
  round: number;
  stage: 'VOTING' | 'REVOTE' | 'JUDGMENT';
  ballots: { voterId: PlayerId; selection: PlayerId | JudgmentChoice | null; weight: number; candidateId?: PlayerId }[];
}

export interface LivingView {
  kind: 'PLAYER';
  gameId: string;
  round: number;
  phase: PublicPhase;
  deadline: number | null;
  self: { id: PlayerId; role: RoleId; faction: Faction };
  seats: PublicSeat[];
  reports: DeathReport[];
  votes: PublishedVote[];
  privateResults: PrivateResult[];
  wolfTeammates?: PlayerId[];
  loverId?: PlayerId;
  twinId?: PlayerId;
  currentTask:
    | { kind: 'NIGHT'; noise: NoiseView; steps: NightStepView[] }
    | { kind: 'DISCUSSION'; canReady: boolean; ready: boolean }
    | { kind: 'WAITING'; message: string }
    | VotingView
    | JudgmentView;
}

export type PlayerView =
  | LivingView
  | { kind: 'DEAD_SCREEN'; shot?: { targets: PlayerId[]; deadline: number | null } }
  | {
    kind: 'HOST';
    gameId: string;
    round: number;
    phase: PublicPhase;
    deadline: number | null;
    seats: Omit<PublicSeat, 'revealedRole'>[];
    pendingPlayerIds: PlayerId[];
    disconnectedPlayerIds: PlayerId[];
    settings: GameSettings;
  }
  | {
    kind: 'GAME_END';
    gameId: string;
    round: number;
    checkpoint: Checkpoint;
    roles: (PublicSeat & { baseRole: RoleId; effectiveRole: RoleId; currentFaction: Faction })[];
    winners: Winner[];
    history?: TimelineEvent[];
  };
