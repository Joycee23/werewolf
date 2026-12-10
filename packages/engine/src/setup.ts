import { ROLE_CATALOGUE, ROLE_IDS, validateSettings } from '@masoi/shared';
import type { GameSettings, RoleId, SeatInput } from '@masoi/shared';
import { reject } from './reject.js';
import { RoleRegistry } from './roles/registry.js';
import { shuffle } from './rng.js';
import type { GameState } from './state.js';
import { record } from './state.js';

export interface CreateGameInput {
  gameId: string;
  seed: string;
  settings: GameSettings;
  seats: SeatInput[];
  now: number;
}

export function setupGame(input: CreateGameInput): GameState {
  const { gameId, seed, settings, seats, now } = input;
  if (typeof gameId !== 'string' || gameId.trim() === '' || typeof seed !== 'string') {
    reject('INVALID_SETUP', 'Mã trận đấu hoặc giá trị khởi tạo không hợp lệ.');
  }
  const issues = validateSettings(settings);
  if (issues.length > 0) reject('INVALID_SETUP', issues.map((issue) => issue.message).join(' '));
  // D-30
  if (!Array.isArray(seats) || seats.length < 4) reject('INVALID_SETUP', 'Cần ít nhất bốn người chơi.');
  const ids = new Set<string>();
  for (const seat of seats) {
    if (!seat || typeof seat.id !== 'string' || seat.id.trim() === '' || seat.id === 'HOST'
      || ids.has(seat.id) || typeof seat.name !== 'string' || seat.name.trim() === ''
      || (seat.isBot !== undefined && typeof seat.isBot !== 'boolean')
      || (seat.connected !== undefined && typeof seat.connected !== 'boolean')) {
      reject('INVALID_SETUP', 'Thông tin ghế hoặc mã người chơi không hợp lệ.');
    }
    ids.add(seat.id);
  }

  const selected = ROLE_IDS.filter((role) => settings.roles[role] > 0);
  if (!selected.some((role) => ROLE_CATALOGUE[role].baseFaction === 'WEREWOLF')) {
    reject('INVALID_SETUP', 'Cần ít nhất một vai thuộc phe Sói.');
  }
  if (selected.reduce((total, role) => total + settings.roles[role], 0) !== seats.length) {
    reject('INVALID_SETUP', 'Tổng số vai phải bằng số người chơi.');
  }
  for (const role of selected) ensureImplemented(role);
  if (settings.roles.DRUNK > 0) {
    for (const role of settings.drunkPool) ensureImplemented(role);
  }

  const state: GameState = {
    gameId, now, settings: structuredClone(settings), rng: { seed, counter: 0 },
    phase: 'NIGHT', round: 0, deadline: null, players: [], readyIds: [], night: null, vote: null,
    deathQueue: [], resolution: null, reports: [], publishedVotes: [], victory: null, log: [],
  };
  const roles = shuffle(selected.flatMap((role) => Array<RoleId>(settings.roles[role]).fill(role)), state.rng);
  state.players = seats.map((seat, index) => {
    const baseRole = roles[index]!;
    const effectiveRole = RoleRegistry[baseRole]?.pickEffectiveRole?.(state) ?? baseRole;
    const player = {
      id: seat.id, seat: index, name: seat.name, isBot: seat.isBot ?? false, connected: seat.connected ?? true,
      status: 'ALIVE' as const, baseRole, effectiveRole, baseFaction: ROLE_CATALOGUE[baseRole].baseFaction,
      currentFaction: ROLE_CATALOGUE[effectiveRole].baseFaction,
      roleState: { usesRemaining: { ...RoleRegistry[effectiveRole]?.initialUses }, flags: {} },
      privateResults: [], inCult: false, loverId: null, twinId: null, team: null, doomed: false, revealedMayor: false,
    };
    record(state, { kind: 'INTERNAL' }, 'ROLE_ASSIGNED', { playerId: player.id, baseRole, effectiveRole });
    return player;
  });
  for (const role of selected) RoleRegistry[role]?.onSetup?.(state);
  record(state, { kind: 'PUBLIC' }, 'GAME_STARTED');
  return state;
}

function ensureImplemented(role: RoleId): void {
  if (!RoleRegistry[role]?.implemented) {
    reject('UNIMPLEMENTED_ROLE', `Vai ${ROLE_CATALOGUE[role].nameVi} chưa được hỗ trợ.`);
  }
}
