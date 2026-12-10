import { ROLE_CATALOGUE, ROLE_IDS, isRoleId } from './roles.js';
import type { RoleCounts, RoleId } from './roles.js';
import { presetFor } from './presets.js';

export type RuleMode = 'V31' | 'V30';
export type PlayMode = 'ONLINE' | 'IN_PERSON';
export const PLAY_MODE_LABELS: Record<PlayMode, string> = {
  ONLINE: 'Chơi online — app làm quản trò, gọi từng vai',
  IN_PERSON: 'Ngồi chung một phòng — có bài tính che vai',
};
export type RoleMode = 'RANDOM' | 'CUSTOM';
export type TieRule = 'ALL_LIVE' | 'ALL_DIE';
export const V30_VOTING_DURATIONS = [60, 120, 180, 240, 300, null] as const;

export interface GameSettings {
  ruleMode: RuleMode;
  playMode: PlayMode;
  /** RANDOM: the server draws a balanced role set for the player count when the game starts. */
  roleMode: RoleMode;
  callMinSeconds: number;
  callMaxSeconds: number | null;
  deathReveal: 'REVEAL' | 'NO_REVEAL';
  bodyguardScope: 'WEREWOLF_ONLY' | 'ALL_ROLES';
  witchKnowsVictim: boolean;
  wolfCubMode: 'NEXT_NIGHT' | 'SAME_NIGHT_SACRIFICE';
  winnerMode: 'MULTIPLE' | 'EXCLUSIVE';
  showHistory: boolean;
  discussionSeconds: number;
  readyToVote: boolean;
  votingSeconds: number | null;
  judgment: boolean;
  tieRule: TieRule;
  judgmentTieRule: TieRule;
  nightTimeoutSeconds: number | null;
  drunkPool: RoleId[];
  roles: RoleCounts;
  chatEnabled: boolean;
  voiceEnabled: boolean;
  bots: { difficulty: 'BASIC' };
}

export function defaultSettings(ruleMode: RuleMode = 'V31'): GameSettings {
  return {
    ruleMode,
    playMode: 'ONLINE',
    roleMode: 'RANDOM',
    callMinSeconds: 6,
    callMaxSeconds: ruleMode === 'V31' ? 45 : null,
    deathReveal: 'REVEAL',
    bodyguardScope: 'WEREWOLF_ONLY',
    witchKnowsVictim: true,
    wolfCubMode: 'NEXT_NIGHT',
    winnerMode: 'MULTIPLE',
    showHistory: true,
    discussionSeconds: 120,
    readyToVote: true,
    votingSeconds: ruleMode === 'V31' ? 45 : 60,
    judgment: false,
    tieRule: 'ALL_LIVE',
    judgmentTieRule: 'ALL_LIVE',
    nightTimeoutSeconds: ruleMode === 'V31' ? 90 : null,
    drunkPool: ['WEREWOLF', 'VILLAGER'],
    roles: presetFor(4)!,
    chatEnabled: true,
    voiceEnabled: true,
    bots: { difficulty: 'BASIC' },
  };
}

export const DEFAULT_SETTINGS = defaultSettings();

export interface SettingsIssue {
  field: keyof GameSettings;
  message: string;
}

export function roleSetupIssues(roles: RoleCounts, playerCount: number, roleMode: RoleMode = 'CUSTOM'): string[] {
  const issues: string[] = [];
  if (playerCount < 4) issues.push('Cần ít nhất bốn người chơi.');
  if (roleMode === 'RANDOM') return issues;
  if (!ROLE_IDS.some((role) => roles[role] > 0 && ROLE_CATALOGUE[role].baseFaction === 'WEREWOLF')) {
    issues.push('Cần ít nhất một vai thuộc phe Sói.');
  }
  if (ROLE_IDS.reduce((total, role) => total + roles[role], 0) !== playerCount) {
    issues.push('Tổng số vai phải bằng số người chơi.');
  }
  return issues;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function positiveSeconds(value: unknown): boolean {
  return typeof value === 'number' && Number.isSafeInteger(value * 1000) && value > 0;
}

const choices = {
  ruleMode: ['V31', 'V30'],
  playMode: ['ONLINE', 'IN_PERSON'],
  roleMode: ['RANDOM', 'CUSTOM'],
  deathReveal: ['REVEAL', 'NO_REVEAL'],
  bodyguardScope: ['WEREWOLF_ONLY', 'ALL_ROLES'],
  wolfCubMode: ['NEXT_NIGHT', 'SAME_NIGHT_SACRIFICE'],
  winnerMode: ['MULTIPLE', 'EXCLUSIVE'],
  tieRule: ['ALL_LIVE', 'ALL_DIE'],
  judgmentTieRule: ['ALL_LIVE', 'ALL_DIE'],
} as const;

export function validateSettings(value: unknown): SettingsIssue[] {
  if (!isRecord(value)) return [{ field: 'ruleMode', message: 'Cấu hình trận đấu không hợp lệ.' }];
  const issues: SettingsIssue[] = [];
  const issue = (field: keyof GameSettings, message: string) => issues.push({ field, message });

  for (const [key, options] of Object.entries(choices)) {
    if (!(options as readonly unknown[]).includes(value[key])) {
      issue(key as keyof typeof choices, 'Giá trị cài đặt không hợp lệ.');
    }
  }
  for (const key of ['witchKnowsVictim', 'showHistory', 'readyToVote', 'judgment', 'chatEnabled', 'voiceEnabled'] as const) {
    if (typeof value[key] !== 'boolean') issue(key, 'Cài đặt này phải được bật hoặc tắt.');
  }
  if (!positiveSeconds(value.discussionSeconds)) {
    issue('discussionSeconds', 'Thời gian thảo luận phải lớn hơn không.');
  }
  const minimum = value.callMinSeconds;
  const maximum = value.callMaxSeconds;
  if (typeof minimum !== 'number' || !positiveSeconds(minimum)
    || !Number.isSafeInteger(minimum * 1000 + 4000)) {
    issue('callMinSeconds', 'Thời gian gọi vai tối thiểu phải lớn hơn không.');
  }
  if (value.ruleMode === 'V30') {
    if (!(V30_VOTING_DURATIONS as readonly unknown[]).includes(value.votingSeconds)) {
      issue('votingSeconds', 'Thời gian bỏ phiếu phải từ một đến năm phút hoặc không giới hạn.');
    }
    if (value.nightTimeoutSeconds !== null) issue('nightTimeoutSeconds', 'Chế độ V30 không giới hạn thời gian ban đêm.');
    if (maximum !== null) issue('callMaxSeconds', 'Chế độ V30 không giới hạn thời gian gọi vai.');
  }
  if (value.ruleMode === 'V31') {
    if (!positiveSeconds(value.votingSeconds)) issue('votingSeconds', 'Thời gian bỏ phiếu phải lớn hơn không.');
    if (!positiveSeconds(value.nightTimeoutSeconds)) issue('nightTimeoutSeconds', 'Thời gian ban đêm phải lớn hơn không.');
    if (typeof maximum !== 'number' || !positiveSeconds(maximum)) {
      issue('callMaxSeconds', 'Thời gian gọi vai tối đa phải lớn hơn không.');
    } else if (typeof minimum === 'number' && maximum < minimum) {
      issue('callMaxSeconds', 'Thời gian gọi vai tối đa phải bằng hoặc lớn hơn mức tối thiểu.');
    }
    if (value.judgment === true) issue('judgment', 'Phán xét chỉ có trong chế độ V30.');
  }

  const roles = value.roles;
  if (!isRecord(roles) || Object.keys(roles).some((key) => !isRoleId(key))) {
    issue('roles', 'Danh sách vai trò không hợp lệ.');
  } else {
    for (const role of ROLE_IDS) {
      const count = roles[role];
      if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0) {
        issue('roles', `Số lượng vai ${ROLE_CATALOGUE[role].nameVi} không hợp lệ.`);
      } else if (ROLE_CATALOGUE[role].singleton && count > 1) {
        issue('roles', `Chỉ có thể chọn tối đa một vai ${ROLE_CATALOGUE[role].nameVi}.`);
      } else if (role === 'TWINS' && count !== 0 && count !== 2) {
        issue('roles', 'Vai Sinh Đôi phải được chọn theo cặp.');
      }
    }
  }

  const pool = value.drunkPool;
  if (!Array.isArray(pool) || pool.length === 0
    || Array.from(pool).some((role) => !isRoleId(role) || role === 'DRUNK' || role === 'TWINS')) {
    issue('drunkPool', 'Danh sách vai của Say Rượu phải có ít nhất một vai hợp lệ và không gồm Say Rượu hoặc Sinh Đôi.');
  }
  if (!isRecord(value.bots) || value.bots.difficulty !== 'BASIC') {
    issue('bots', 'Mức độ của máy phải là Cơ bản.');
  }
  return issues;
}
