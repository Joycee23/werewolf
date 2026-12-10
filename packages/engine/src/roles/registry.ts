import type {
  AbilityInput, NightStepView, PlayerId, RoleId, WinnerKind,
} from '@masoi/shared';
import type {
  AbilityTask, DeathEvent, DeathPrompt, GameState, NightStep, PlayerState,
} from '../state.js';
import { werewolf } from './werewolf.js';
import { villager } from './villager.js';
import { seer } from './seer.js';
import { bodyguard } from './bodyguard.js';
import { witch } from './witch.js';
import { hunter } from './hunter.js';
import { drunk } from './drunk.js';
import { bigBadWolf } from './big-bad-wolf.js';
import { cultLeader } from './cult-leader.js';
import { cupid } from './cupid.js';
import { cursed } from './cursed.js';
import { doppelganger } from './doppelganger.js';
import { idiot } from './idiot.js';
import { mayor } from './mayor.js';
import { prince } from './prince.js';
import { tanner } from './tanner.js';
import { toughGuy } from './tough-guy.js';
import { twins } from './twins.js';
import { vampire } from './vampire.js';
import { wolfCub } from './wolf-cub.js';
import { wolfSeer } from './wolf-seer.js';

export interface VoteHooks {
  canAbstain?: (player: PlayerState, state: GameState) => boolean;
  weight?: (player: PlayerState, state: GameState) => number;
  reveal?: (player: PlayerState, state: GameState) => void;
  canReveal?: (player: PlayerState, state: GameState) => boolean;
  cancelExecution?: (player: PlayerState, state: GameState) => boolean;
}

export interface RoleDefinition {
  implemented: boolean;
  pickEffectiveRole?: (state: GameState) => RoleId;
  hideBaseRoleFromSelf?: boolean;
  initialUses?: Readonly<Record<string, number>>;
  onSetup?: (state: GameState) => void;
  nightSteps?: (state: GameState, player: PlayerState) => NightStep[];
  abilityNeeded?: (state: GameState, player: PlayerState, task: AbilityTask) => boolean;
  abilityStillValid?: (state: GameState, player: PlayerState, task: AbilityTask) => boolean;
  abilityView?: (state: GameState, player: PlayerState, task: AbilityTask) => NightStepView;
  confirmAbility?: (state: GameState, player: PlayerState, task: AbilityTask, input: AbilityInput) => AbilityInput;
  nightAttacks?: (state: GameState, player: PlayerState) => DeathEvent[];
  attackOrder?: number;
  wolfSideTarget?: (state: GameState, player: PlayerState) => PlayerId | undefined;
  packBonus?: (state: GameState) => { sacrificeId?: PlayerId } | undefined;
  protects?: (state: GameState, player: PlayerState, attack: DeathEvent) => boolean;
  heals?: (state: GameState, player: PlayerState, attack: DeathEvent) => boolean;
  interceptsAttack?: (state: GameState, victim: PlayerState, attack: DeathEvent) => boolean;
  beforeNightDeaths?: (state: GameState, player: PlayerState) => void;
  afterNight?: (state: GameState, player: PlayerState) => void;
  onNightStart?: (state: GameState, player: PlayerState) => void;
  roleWarning?: string;
  hunterVampireTarget?: boolean;
  onDeath?: (state: GameState, player: PlayerState, death: DeathEvent) => DeathPrompt | undefined;
  onAnyDeath?: (state: GameState, player: PlayerState, death: DeathEvent) => void;
  resolveDeathPrompt?: (state: GameState, player: PlayerState, targetId: PlayerId | null) => void;
  vote?: VoteHooks;
  victory?: {
    kind: WinnerKind;
    satisfied: (state: GameState, player: PlayerState, living: PlayerState[]) => boolean;
  };
}

export const RoleRegistry: Readonly<Partial<Record<RoleId, RoleDefinition>>> = {
  WEREWOLF: werewolf,
  VILLAGER: villager,
  SEER: seer,
  BODYGUARD: bodyguard,
  WITCH: witch,
  HUNTER: hunter,
  DRUNK: drunk,
  TANNER: tanner,
  VAMPIRE: vampire,
  CULT_LEADER: cultLeader,
  BIG_BAD_WOLF: bigBadWolf,
  CUPID: cupid,
  CURSED: cursed,
  DOPPELGANGER: doppelganger,
  IDIOT: idiot,
  MAYOR: mayor,
  PRINCE: prince,
  TOUGH_GUY: toughGuy,
  TWINS: twins,
  WOLF_CUB: wolfCub,
  WOLF_SEER: wolfSeer,
};
