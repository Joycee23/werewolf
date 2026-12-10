import { MAX_CHAT_LENGTH, MAX_ROOM_PLAYERS, ROOM_CODE_ALPHABET } from './protocol.js';
import type { AbilityInput, ClientCommand, ClientMessage, RejectCode } from './protocol.js';
import { isRoleId } from './roles.js';
import { defaultSettings, validateSettings } from './settings.js';
import { isVoiceSignal } from './voice.js';

type Check = (value: unknown) => boolean;
type Fields<T> = { [Key in keyof Omit<T, 'type'>]-?: Check };
type MessageFields<T extends { type: string }> = {
  [Kind in T['type']]: Fields<Extract<T, { type: Kind }>>;
};

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && Object.getPrototypeOf(value) === Object.prototype;
}

function matches(value: unknown, fields: Record<string, Check>, tagged = false): boolean {
  return record(value)
    && Object.keys(value).every((key) => (tagged && key === 'type') || Object.hasOwn(fields, key))
    && Object.entries(fields).every(([key, check]) => check(value[key]));
}

function optional(check: Check): Check {
  return (value) => value === undefined || check(value);
}

function list(check: Check, max: number): Check {
  return (value) => Array.isArray(value) && value.length <= max && value.every(check);
}

function trimmedText(min: number, max: number): Check {
  return (value) => {
    if (typeof value !== 'string') return false;
    const length = Array.from(value.trim()).length;
    return length >= min && length <= max;
  };
}

function integerIn(min: number, max: number): Check {
  return (value) => typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;
}

const id = trimmedText(1, 128);
const name = trimmedText(1, 60);
const nullableId: Check = (value) => value === null || id(value);
const roomCodePattern = new RegExp('^[' + ROOM_CODE_ALPHABET + ']{6}$', 'i');
const settingsKeys = new Set(Object.keys(defaultSettings()));
const abilityFields = {
  targetId: optional(id),
  targetIds: optional(list(id, MAX_ROOM_PLAYERS)),
  direction: optional((value) => value === 'LEFT' || value === 'RIGHT'),
  heal: optional((value) => matches(value, { targetId: optional(id) })),
  poisonTargetId: optional(id),
} satisfies Fields<AbilityInput>;

const commands: MessageFields<ClientCommand> = {
  ANSWER_NOISE: { answer: Number.isSafeInteger },
  WOLF_PICK: {
    targetId: id, extraTargetIds: optional(list(id, 2)),
    sacrificeCub: optional((value) => typeof value === 'boolean'),
  },
  WOLF_CONFIRM: {},
  USE_ABILITY: { stepId: id, input: (value) => matches(value, abilityFields) },
  SKIP_ABILITY: { stepId: id },
  HUNTER_SHOT: { targetId: nullableId },
  READY_TO_VOTE: {},
  SELECT_VOTE: { targetId: nullableId },
  SELECT_JUDGMENT: { candidateId: id, choice: (value) => value === 'DEATH' || value === 'LIFE' },
  LOCK_VOTE: { candidateId: optional(id) },
  UNLOCK_VOTE: { candidateId: optional(id) },
  REVEAL_ROLE: {},
  START_VOTING: {},
  REMOVE_PLAYER: { playerId: id },
};

const messages: MessageFields<ClientMessage> = {
  CREATE_ROOM: { name },
  JOIN_ROOM: { code: (value) => typeof value === 'string' && roomCodePattern.test(value.trim()), name },
  RECONNECT: { sessionToken: (value) => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value) },
  LEAVE_ROOM: {},
  REORDER_SEATS: { playerIds: list(id, MAX_ROOM_PLAYERS) },
  UPDATE_SETTINGS: {
    settings: (value) => record(value) && Object.keys(value).every((key) => settingsKeys.has(key))
      && matches(value.bots, { difficulty: (difficulty) => difficulty === 'BASIC' }),
  },
  SET_ROLES: {
    roles: (value) => record(value)
      && Object.entries(value).every(([role, count]) => isRoleId(role) && integerIn(0, MAX_ROOM_PLAYERS)(count)),
  },
  APPLY_PRESET: { playerCount: optional(integerIn(4, MAX_ROOM_PLAYERS)) },
  ADD_BOT: { name: optional(name) },
  REMOVE_BOT: { playerId: id },
  KICK_PLAYER: { playerId: id },
  START_GAME: {},
  RESTART_GAME: { toLobby: optional((value) => typeof value === 'boolean') },
  CHAT: { text: trimmedText(1, MAX_CHAT_LENGTH) },
  VOICE_SIGNAL: { to: id, data: isVoiceSignal },
  VOICE_STATE: { speaking: (value) => typeof value === 'boolean', muted: (value) => typeof value === 'boolean' },
  COMMAND: { command: record },
};

export type ClientMessageValidation =
  | { kind: 'VALID'; message: ClientMessage }
  | { kind: 'IGNORE' }
  | { kind: 'INVALID'; error: RejectCode; message: string };

const INVALID = { kind: 'INVALID', error: 'INVALID_COMMAND', message: 'Tin nhắn không hợp lệ.' } as const;

export function validateClientMessage(value: unknown): ClientMessageValidation {
  if (!record(value) || typeof value.type !== 'string') return INVALID;
  if (!Object.hasOwn(messages, value.type)) return { kind: 'IGNORE' };
  if (!matches(value, messages[value.type as ClientMessage['type']], true)) {
    return value.type === 'CHAT'
      ? { ...INVALID, message: 'Tin nhắn trò chuyện phải có từ 1 đến 300 ký tự.' }
      : INVALID;
  }
  if (value.type === 'COMMAND') {
    const command = value.command;
    if (!record(command) || typeof command.type !== 'string') return INVALID;
    if (command.type === 'SET_CONNECTED') {
      return { kind: 'INVALID', error: 'FORBIDDEN', message: 'Chỉ máy chủ được cập nhật trạng thái kết nối.' };
    }
    if (!Object.hasOwn(commands, command.type)) return { kind: 'IGNORE' };
    if (!matches(command, commands[command.type as ClientCommand['type']], true)) return INVALID;
  }
  if (value.type === 'UPDATE_SETTINGS') {
    const issues = validateSettings(value.settings);
    if (issues.length) {
      return { kind: 'INVALID', error: 'INVALID_SETUP', message: issues.map((issue) => issue.message).join(' ') };
    }
  }
  return { kind: 'VALID', message: value as ClientMessage };
}
