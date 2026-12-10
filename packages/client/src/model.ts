import { ROLE_CATALOGUE } from '@masoi/shared';
import type { Faction, LobbyView, PlayerView, PublicPhase, PublicSeat, RoleId, WinnerKind } from '@masoi/shared';

export const phases: Record<PublicPhase, string> = {
  NIGHT: 'Ban đêm', DAY_DISCUSSION: 'Thảo luận', VOTING: 'Bỏ phiếu',
  REVOTE: 'Bỏ phiếu lại', JUDGMENT: 'Phán xét',
};

export const factions: Record<Faction, string> = { VILLAGE: 'Phe Dân', WEREWOLF: 'Phe Sói', NEUTRAL: 'Phe Trung Lập' };
export const winnerNames: Record<WinnerKind, [string, Faction]> = {
  VILLAGE: ['Phe Dân', 'VILLAGE'], WEREWOLF: ['Phe Sói', 'WEREWOLF'], TANNER: ['Chán Đời', 'NEUTRAL'],
  LOVERS: ['Cặp Đôi', 'NEUTRAL'], VAMPIRE: ['Ma Cà Rồng', 'NEUTRAL'], CULT: ['Giáo Phái', 'NEUTRAL'],
};

export const roleName = (role: RoleId): string => ROLE_CATALOGUE[role].nameVi;
export const seatName = (seats: readonly PublicSeat[], id: string): string =>
  seats.find((seat) => seat.id === id)?.name ?? 'Người chơi';

export function countdown(deadline: number, now: number): string {
  const seconds = Math.max(0, Math.ceil((deadline - now) / 1000));
  return Math.floor(seconds / 60).toString().padStart(2, '0') + ':' + (seconds % 60).toString().padStart(2, '0');
}

export function balanceLabel(score: number): string {
  return score === 0 ? 'Cân bằng' : score > 0 ? 'Lệch Dân' : 'Lệch Sói';
}

export function screenFor(lobby: LobbyView | undefined, view: PlayerView | undefined) {
  if (view?.kind === 'PLAYER') {
    return { kind: 'TABLE', view, seats: [...view.seats].sort((a, b) => a.seat - b.seat),
      night: view.phase === 'NIGHT' } as const;
  }
  if (view?.kind === 'DEAD_SCREEN') return { kind: 'DEAD', shot: view.shot } as const;
  if (view?.kind === 'GAME_END') return { kind: 'END', view } as const;
  if (lobby) return { kind: 'LOBBY', view: lobby } as const;
  return { kind: 'HOME' } as const;
}

export function websocketAddress(address: string): string | null {
  if (!address.trim()) return null;
  const value = address.trim();
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(?=[:/]|$)/i.test(value);
  try {
    const url = new URL(/^[a-z]+:\/\//i.test(value) ? value : (local ? 'http://' : 'https://') + value);
    if (url.username || url.password || url.hash) return null;
    if (url.protocol === 'https:') url.protocol = 'wss:';
    if (url.protocol === 'http:') url.protocol = 'ws:';
    return url.protocol === 'ws:' || url.protocol === 'wss:' ? url.href : null;
  } catch {
    return null;
  }
}
