import type { Faction, RoleCounts, RoleId } from './roles.js';
import type { GameSettings } from './settings.js';
import type { IceServer, VoiceChannel, VoiceSignal } from './voice.js';

export type PlayerId = string;
export type ViewerId = PlayerId | 'HOST';
export type PlayerStatus = 'ALIVE' | 'DEAD' | 'REMOVED';
export type JudgmentChoice = 'DEATH' | 'LIFE';
export type Checkpoint = 'A' | 'B';
export type WinnerKind = 'TANNER' | 'LOVERS' | 'VAMPIRE' | 'CULT' | 'WEREWOLF' | 'VILLAGE';
export type PublicPhase = 'NIGHT' | 'DAY_DISCUSSION' | 'VOTING' | 'REVOTE' | 'JUDGMENT';

export type NightCallRole = Extract<RoleId, 'CUPID' | 'TWINS' | 'DOPPELGANGER' | 'BODYGUARD'
  | 'SEER' | 'WEREWOLF' | 'WOLF_SEER' | 'WITCH' | 'VAMPIRE' | 'CULT_LEADER'>;

export interface NightCallView {
  callId: string;
  role: NightCallRole;
  caption: string;
  endsAt?: number;
}

export interface SeatInput {
  id: PlayerId;
  name: string;
  isBot?: boolean;
  connected?: boolean;
}

export interface AbilityInput {
  targetId?: PlayerId;
  targetIds?: PlayerId[];
  direction?: 'LEFT' | 'RIGHT';
  heal?: { targetId?: PlayerId };
  poisonTargetId?: PlayerId;
}

export type PlayerCommand =
  | { type: 'ANSWER_NOISE'; answer: number }
  | { type: 'WOLF_PICK'; targetId: PlayerId; extraTargetIds?: PlayerId[]; sacrificeCub?: boolean }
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
export type ClientCommand = PlayerCommand | Exclude<HostCommand, { type: 'SET_CONNECTED' }>;
export type ClientMessage =
  | { type: 'CREATE_ROOM'; name: string }
  | { type: 'JOIN_ROOM'; code: string; name: string }
  | { type: 'RECONNECT'; sessionToken: string }
  | { type: 'LEAVE_ROOM' }
  | { type: 'REORDER_SEATS'; playerIds: PlayerId[] }
  | { type: 'UPDATE_SETTINGS'; settings: GameSettings }
  | { type: 'SET_ROLES'; roles: Partial<RoleCounts> }
  | { type: 'APPLY_PRESET'; playerCount?: number }
  | { type: 'ADD_BOT'; name?: string }
  | { type: 'REMOVE_BOT'; playerId: PlayerId }
  | { type: 'KICK_PLAYER'; playerId: PlayerId }
  | { type: 'START_GAME' }
  | { type: 'RESTART_GAME'; toLobby?: boolean }
  | { type: 'CHAT'; text: string }
  | { type: 'VOICE_SIGNAL'; to: PlayerId; data: VoiceSignal }
  | { type: 'VOICE_STATE'; speaking: boolean; muted: boolean }
  | { type: 'COMMAND'; command: ClientCommand };

export const MAX_ROOM_PLAYERS = 30;
export const ROOM_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const MAX_CHAT_LENGTH = 300;

export interface LobbyView {
  code: string;
  hostId: PlayerId | null;
  seats: { id: PlayerId; seat: number; name: string; isBot: boolean; connected: boolean }[];
  settings: GameSettings;
  setupIssues?: string[];
}

export type ChatChannel = 'LOBBY' | 'DAY' | 'WOLF_PACK';
export type ServerMessage =
  | { type: 'SESSION'; code: string; playerId: PlayerId; sessionToken: string }
  | { type: 'LOBBY'; view: LobbyView }
  | { type: 'ROOM_LEFT'; reason: 'LEFT' | 'KICKED' | 'EXPIRED' }
  | { type: 'VIEW'; view: PlayerView; audience?: 'HOST'; roomHost?: boolean }
  | { type: 'CHAT'; channel: ChatChannel; playerId: PlayerId; name: string; text: string; at: number }
  | { type: 'VOICE_CHANNEL'; channel: VoiceChannel | null; peers: PlayerId[]; iceServers: IceServer[] }
  | { type: 'VOICE_SIGNAL'; from: PlayerId; data: VoiceSignal }
  | { type: 'VOICE_PEER_STATE'; playerId: PlayerId; speaking: boolean; muted: boolean }
  | { type: 'REJECTED'; error: RejectCode; message: string };

export type RejectCode =
  | 'INVALID_SETUP' | 'UNIMPLEMENTED_ROLE' | 'INVALID_TIME' | 'DEADLINE_PASSED'
  | 'INVALID_COMMAND' | 'INVALID_PHASE' | 'FORBIDDEN' | 'UNKNOWN_PLAYER'
  | 'NOT_ALIVE' | 'INVALID_TARGET' | 'ALREADY_COMPLETED' | 'DEPENDENCY_PENDING'
  | 'REQUIRED_ACTION' | 'NO_USES' | 'VOTE_LOCKED' | 'VOTE_NOT_SELECTED'
  | 'ROOM_NOT_FOUND' | 'ROOM_FULL' | 'SESSION_INVALID' | 'RATE_LIMITED' | 'SERVER_ERROR';

export interface PublicSeat {
  id: PlayerId;
  seat: number;
  name: string;
  status: PlayerStatus;
  revealedRole?: RoleId;
  connected?: boolean;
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

export type PrivateResult = {
  type: 'SEER_RESULT';
  round: number;
  targetId: PlayerId;
  result: 'WEREWOLF' | 'VAMPIRE' | 'NEITHER';
} | {
  type: 'WOLF_SEER_RESULT';
  round: number;
  targetId: PlayerId;
  result: 'SEER' | 'NOT_SEER';
} | {
  type: 'CULT_RECRUITED';
  round: number;
  targetId: PlayerId;
} | {
  type: 'ROLE_NOTICE';
  round: number;
  message: string;
};

export interface PackOptions {
  extraTargetLimit: number;
  canSacrificeCub: boolean;
  extraTargetIds: PlayerId[];
  sacrificeCub: boolean;
}

export interface NoiseView {
  left: number;
  operator: '+' | '-';
  right: number;
  choices: number[];
  completed: boolean;
  retries?: number;
}

export type NightStepView =
  | { id: string; kind: 'WAITING'; waitingFor: string; message: string; required?: boolean }
  | { id: string; kind: 'DONE' }
  | {
    id: string;
    kind: 'WOLF_TARGET';
    targets: PlayerId[];
    selected: PlayerId | null;
    confirmed: boolean;
    options?: PackOptions;
    firstPick?: { targetId: PlayerId; extraTargetIds?: PlayerId[]; sacrificeCub?: boolean };
    teammatePicks?: { playerId: PlayerId; targetId: PlayerId | null; confirmed: boolean;
      extraTargetIds?: PlayerId[]; sacrificeCub?: boolean }[];
  }
  | { id: string; kind: 'SEER' | 'BODYGUARD' | 'WOLF_SEER' | 'DOPPELGANGER' | 'VAMPIRE' | 'CULT_LEADER'; targets: PlayerId[]; optional: boolean }
  | { id: string; kind: 'CUPID'; targets: PlayerId[]; targetCount: 2; optional: boolean }
  | { id: string; kind: 'BIG_BAD_WOLF'; directions: Partial<Record<'LEFT' | 'RIGHT', PlayerId>>; optional: boolean }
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
  playMode?: 'ONLINE';
  currentCall?: NightCallView;
  deadline: number | null;
  self: { id: PlayerId; role: RoleId; faction: Faction };
  seats: PublicSeat[];
  reports: DeathReport[];
  votes: PublishedVote[];
  privateResults: PrivateResult[];
  wolfTeammates?: PlayerId[];
  loverId?: PlayerId;
  twinId?: PlayerId;
  roleWarning?: { tone: 'RED'; message: string };
  canRevealRole?: boolean;
  chatEnabled?: boolean;
  voteStyle?: 'LOCK_UNLOCK' | 'PERMANENT';
  currentTask:
    | { kind: 'NIGHT'; noise?: NoiseView; steps: NightStepView[] }
    | { kind: 'SLEEPING'; caption: string }
    | { kind: 'DISCUSSION'; canReady: boolean; ready: boolean; readyCount?: number }
    | { kind: 'WAITING'; message: string }
    | VotingView
    | JudgmentView;
}

export type PlayerView =
  | LivingView
  | { kind: 'DEAD_SCREEN'; shot?: {
    targets: PlayerId[]; deadline: number | null; targetNames?: Record<PlayerId, string>;
  } }
  | {
    kind: 'HOST';
    gameId: string;
    round: number;
    phase: PublicPhase;
    deadline: number | null;
    seats: Omit<PublicSeat, 'revealedRole'>[];
    pendingPlayerIds: PlayerId[];
    nightStatus?: string;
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
