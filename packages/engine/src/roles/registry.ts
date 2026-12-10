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
import { cultLeader, tanner, vampire } from './neutral-victory.js';

export interface VoteHooks {
  canAbstain?: (player: PlayerState, state: GameState) => boolean;
  weight?: (player: PlayerState, state: GameState) => number;
  reveal?: (player: PlayerState, state: GameState) => void;
  cancelExecution?: (player: PlayerState, state: GameState) => boolean;
}

export interface RoleDefinition {
  implemented: boolean;
  pickEffectiveRole?: (state: GameState) => RoleId;
  initialUses?: Readonly<Record<string, number>>;
  nightSteps?: (state: GameState, player: PlayerState) => NightStep[];
  abilityView?: (state: GameState, player: PlayerState, task: AbilityTask) => NightStepView;
  confirmAbility?: (state: GameState, player: PlayerState, task: AbilityTask, input: AbilityInput) => AbilityInput;
  nightAttacks?: (state: GameState, player: PlayerState) => DeathEvent[];
  protects?: (state: GameState, player: PlayerState, attack: DeathEvent) => boolean;
  heals?: (state: GameState, player: PlayerState, attack: DeathEvent) => boolean;
  interceptsAttack?: (state: GameState, victim: PlayerState, attack: DeathEvent) => boolean;
  afterNight?: (state: GameState, player: PlayerState) => void;
  onNightStart?: (state: GameState, player: PlayerState) => void;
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
};
