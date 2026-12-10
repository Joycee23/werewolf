import type { PlayerView } from '@masoi/shared';

const NIGHT_FALL = 'Màn đêm buông xuống, cả làng đi ngủ';
const DAWN = 'Trời sáng rồi, cả làng thức dậy';

export const VILLAGE_STORY = [
  'Làng Sương Mù nép dưới chân núi đá, giữa những thửa ruộng bậc thang.',
  'Tối nào, dân làng cũng quây quần bên bếp lửa dưới gốc đa.',
  'Đêm qua, sói từ trên núi đã lần xuống tận hàng rào.',
  'Đêm nay, ai sẽ còn ngồi bên lửa khi trời sáng?',
];

function onlineNight(view: PlayerView | undefined) {
  return view?.kind === 'PLAYER' && view.playMode === 'ONLINE' && view.phase === 'NIGHT' ? view : undefined;
}

// Only public phase transitions and the public call caption can enter the speech queue.
export function narrationLines(previous: PlayerView | undefined, next: PlayerView): string[] {
  const priorNight = onlineNight(previous);
  const night = onlineNight(next);
  const sameNight = priorNight && night && priorNight.gameId === night.gameId && priorNight.round === night.round;
  if (night) {
    const lines = sameNight ? [] : [NIGHT_FALL];
    if (night.currentCall && (!sameNight || priorNight.currentCall?.callId !== night.currentCall.callId)) {
      lines.push(night.currentCall.caption);
    }
    return lines;
  }
  if (priorNight && (next.kind === 'PLAYER' || (next.kind === 'GAME_END' && next.checkpoint === 'A'))
    && next.gameId === priorNight.gameId && next.round === priorNight.round) return [DAWN];
  return [];
}

export function vietnameseVoice<T extends { lang: string }>(voices: readonly T[]): T | undefined {
  return voices.find(({ lang }) => lang.toLowerCase() === 'vi-vn')
    ?? voices.find(({ lang }) => /^vi(?:-|$)/i.test(lang));
}
