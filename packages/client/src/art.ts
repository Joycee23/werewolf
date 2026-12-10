import { ROLE_CATALOGUE } from '@masoi/shared';
import type { Faction, RoleId } from '@masoi/shared';

const designs: Record<RoleId, string> = {
  WEREWOLF: '<path d="M12 10 26 22 32 16 38 22 52 10 49 41 32 55 15 41Z"/><path d="m21 32 6 2m16-2-6 2m-9 10 4 3 4-3"/>',
  WOLF_SEER: '<path d="M41 10a23 23 0 1 0 13 32A25 25 0 0 1 41 10Z"/><path d="M20 33q12-14 24 0-12 14-24 0Z"/><circle cx="32" cy="33" r="4"/>',
  WOLF_CUB: '<path d="M15 45c0-5 8-17 17-17s17 12 17 17c0 10-10 9-17 5-7 4-17 5-17-5Z"/><ellipse cx="14" cy="24" rx="4" ry="6"/><ellipse cx="25" cy="16" rx="4" ry="6"/><ellipse cx="39" cy="16" rx="4" ry="6"/><ellipse cx="50" cy="24" rx="4" ry="6"/>',
  BIG_BAD_WOLF: '<path d="m14 24 12 9 6-5 6 5 12-9-5 20-13 11-13-11Z"/><path d="M17 18 13 8l12 6 7-8 7 8 12-6-4 10Z"/><path d="m23 38 4 2m14-2-4 2m-8 7 3 2 3-2"/>',
  CURSED: '<path d="M32 9a23 23 0 1 0 0 46 23 23 0 0 0 0-46Z"/><path d="M32 9v46m1-20 9-10 4 9 7 3-8 8-12 1M16 25l7 3m-7 9 7-3"/>',
  DOPPELGANGER: '<path d="m32 8 19 9v16l-4 13-15 10-15-10-4-13V17Z"/><path d="M32 9v46m-13-27 8 3-8 4m26-7-8 3 8 4m-18 9 5 3 5-3"/>',
  CUPID: '<path d="M16 11c24 2 35 13 38 37L16 11l-5 41 43-4M13 49 46 15m-9 1 9-1-1 9"/><path d="M45 54c-12-6-6-14 0-9 6-5 12 3 0 9Z"/>',
  SEER: '<path d="M7 33q25-30 50 0Q32 63 7 33Z"/><circle cx="32" cy="33" r="9"/><path d="M32 7v6m-15-2 4 5m26-5-4 5"/>',
  BODYGUARD: '<path d="M32 9 51 16v15c0 12-8 19-19 24-11-5-19-12-19-24V16Z"/><path d="M32 20v24m-9-12h18"/>',
  WITCH: '<path d="M12 14h15m-11 0v14L8 44a6 6 0 0 0 5 9h15a6 6 0 0 0 5-9l-9-16V14m-13 27h19M41 22h12m-9 0v9c-13 9-9 22 3 22s16-13 3-22v-9m-10 19h14"/><circle cx="34" cy="12" r="2"/>',
  HUNTER: '<path d="M10 18q22 18 44 0L32 40 10 18Zm22 30V10m-6 7 6-7 6 7m-13 37 7-6 7 6"/>',
  TWINS: '<circle cx="21" cy="20" r="7"/><circle cx="43" cy="20" r="7"/><path d="M9 51V39a12 12 0 0 1 24 0m22 12V39a12 12 0 0 0-24 0M17 42l8 8h14l8-8"/>',
  TOUGH_GUY: '<path d="M18 49v-9l-7-8v-8l8-3v-7h7v-4h8v4h8v5h8v19l-8 11v6H18Zm1-28 9 5v11m6-23v11m8-6v9m-16 2h16"/>',
  IDIOT: '<path d="M14 43c-3-12-4-18 1-28l10 15L32 9l7 21 10-15c5 10 4 16 1 28Zm2 0v8h32v-8"/><circle cx="13" cy="12" r="3"/><circle cx="32" cy="7" r="3"/><circle cx="51" cy="12" r="3"/>',
  PRINCE: '<path d="m10 20 12 11 10-16 10 16 12-11-6 26H16Zm6 26v7h32v-7"/><circle cx="32" cy="11" r="3"/><path d="m32 32 4 4-4 4-4-4Z"/>',
  MAYOR: '<path d="M12 13h12l28 32-9 8-31-35Zm15 20a7 7 0 1 0-10 10 7 7 0 0 0 10-10Zm-5 11-8 9m2-2 3 3"/><path d="m36 17 4-5 4 5-4 5Z"/>',
  DRUNK: '<path d="M11 22h35v23l-6 9H17l-6-9Zm35 6h6a5 5 0 0 1 5 5v4a7 7 0 0 1-7 7h-4M11 33h35m-26 5v8m9-8v8m9-8v8"/><path d="M16 19c0-5 6-8 11-5 5-7 16-3 16 5"/>',
  TANNER: '<path d="M14 55V33a15 15 0 0 1 30 0v22M8 55h45M29 28v17m-6-12h12m18-24v10c0 8-9 8-9 1 0-4 5-6 9-1"/>',
  VAMPIRE: '<path d="M9 23q23-16 46 0L43 42l-5-12H26l-5 12Zm6 2 5 22 8-16m21-6-5 22-8-16M25 51l7 4 7-4"/>',
  CULT_LEADER: '<path d="M9 52c0-20 10-30 23-43 13 13 23 23 23 43Zm10 0c0-13 5-24 13-31 8 7 13 18 13 31m-17 0V40h8v12"/><path d="M32 38c-7-4-4-8 0-12 4 4 7 8 0 12Z"/>',
  VILLAGER: '<path d="m9 30 23-19 23 19M14 26v26h36V26m-24 26V37h12v15m2-37v-5h8v12M18 35h3m22 0h3"/>',
};

const ns = 'http://www.w3.org/2000/svg';
export function emblem(role: RoleId, faction: Faction = ROLE_CATALOGUE[role].baseFaction): SVGSVGElement {
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 64 64');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'emblem faction-' + faction);
  // All paths belong to the fixed role catalogue above.
  svg.innerHTML = '<circle class="emblem-rim" cx="32" cy="32" r="30"/><g fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" transform="translate(5 5) scale(.844)">' + designs[role] + '</g>';
  return svg;
}

export function glyph(name: 'copy' | 'arrow' | 'flame' | 'moon' | 'speaker' | 'speaker-off'): SVGSVGElement {
  const paths = {
    copy: '<rect x="8" y="8" width="11" height="12" rx="2"/><path d="M15 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h2"/>',
    arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
    flame: '<path d="M12 3c3 5 7 7 7 12a7 7 0 0 1-14 0c0-3 2-5 3-6 0 3 2 4 2 4 3-4 2-7 2-10Z"/><path d="M10 18c0-2 2-3 2-4 2 2 3 3 2 5"/>',
    moon: '<path d="M20.7 14.4A9.2 9.2 0 0 1 9.6 3.3a9.2 9.2 0 1 0 11.1 11.1Z"/>',
    speaker: '<path d="M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6m2-8a7 7 0 0 1 0 10"/>',
    'speaker-off': '<path d="M4 9h4l5-4v14l-5-4H4zM16 10l4 4m0-4-4 4"/>',
  };
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'glyph');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = '<g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + paths[name] + '</g>';
  return svg;
}
