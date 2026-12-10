// Character art for Làng Sương Mù, drawn in code as SVG.
// villagerFigure(): the role-neutral villager shown in each seat at the table. Its look comes
// from the seat number only, so it never reveals a role.
// rolePortrait(): a bust portrait for each role, shown only to its owner (role card) and on
// public reveals and the end screen.
import type { Faction, RoleId } from '@masoi/shared';
import { ROLE_CATALOGUE } from '@masoi/shared';

const ns = 'http://www.w3.org/2000/svg';
const INK = '#2a1d17';

type Hat = 'none' | 'nonla' | 'khanvan' | 'khanxep' | 'hood' | 'canhchuon' | 'helmet' | 'furhat' | 'crooked' | 'scarf';
type Hair = 'short' | 'bun' | 'long' | 'bald' | 'tuft';
type Mouth = 'smile' | 'flat' | 'frown' | 'grin' | 'fangs' | 'open';

interface Person {
  skin: number; outfit: string; trim: string; hair: Hair; hairColor?: string; hat: Hat; hatColor?: string;
  mouth: Mouth; brows?: 'calm' | 'stern' | 'sad' | 'raised'; beard?: 'long' | 'full' | 'stubble';
  blush?: boolean; eyes?: 'open' | 'closed' | 'glow' | 'squint';
  behind?: string; front?: string; face?: string;
}

const skins: [string, string][] = [['#f2cba3', '#d9a77d'], ['#dcab7f', '#bd875d'], ['#b98058', '#96603e']];

function head(p: Person): string {
  const [skin, shade] = skins[p.skin % 3]!;
  const hairColor = p.hairColor ?? '#231915';
  let s = '';
  // Hair behind the head.
  if (p.hair === 'long') s += `<path d="M31 50C29 70 30 84 36 90H64C70 84 71 70 69 50Z" fill="${hairColor}"/>`;
  if (p.hair === 'bun' && p.hat === 'none') s += `<circle cx="50" cy="35" r="7.5" fill="${hairColor}"/>`;
  s += `<rect x="44" y="70" width="12" height="15" fill="${shade}"/>`;
  s += `<ellipse cx="33.5" cy="59" rx="3.2" ry="5" fill="${shade}"/><ellipse cx="66.5" cy="59" rx="3.2" ry="5" fill="${shade}"/>`;
  s += `<ellipse cx="50" cy="57" rx="16.5" ry="19" fill="${skin}"/>`;
  s += `<path d="M36 66C40 76 60 76 64 66C62 74 57 76 50 76.5C43 76 38 74 36 66Z" fill="${shade}" opacity=".45"/>`;
  // Hair on top.
  if (p.hair === 'short' || p.hair === 'long' || p.hair === 'bun') {
    s += `<path d="M33 56C31 40 42 36.5 51 37C61 37 70 43 67 56C64 47 57 44.5 50 45C43 45 37 48.5 33 56Z" fill="${hairColor}"/>`;
  }
  if (p.hair === 'tuft') s += `<path d="M44 40C46 33 50 31 54 33C52 35 51 37 52 40Z" fill="${hairColor}"/>`;
  // Face.
  const eye = p.eyes ?? 'open';
  if (eye === 'closed') s += `<path d="M40 59q3 2 6 0M54 59q3 2 6 0" stroke="${INK}" stroke-width="1.4" fill="none" stroke-linecap="round"/>`;
  else if (eye === 'squint') s += `<path d="M40 59h6M54 59h6" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/>`;
  else if (eye === 'glow') s += `<path d="M39 57l7 2-6 1.5ZM61 57l-7 2 6 1.5Z" fill="#ffb347"/>`;
  else s += `<ellipse cx="43" cy="59" rx="2.1" ry="2.5" fill="${INK}"/><ellipse cx="57" cy="59" rx="2.1" ry="2.5" fill="${INK}"/><circle cx="43.7" cy="58.2" r=".7" fill="#fff"/><circle cx="57.7" cy="58.2" r=".7" fill="#fff"/>`;
  const brows = { calm: 'M39 53q4-2 8 0M53 53q4-2 8 0', stern: 'M39 52l8 2.5M61 52l-8 2.5', sad: 'M39 54l8-2.5M61 54l-8-2.5', raised: 'M39 51q4-3 8-1M53 50q4-2 8 1' }[p.brows ?? 'calm'];
  s += `<path d="${brows}" stroke="${INK}" stroke-width="1.5" fill="none" stroke-linecap="round"/>`;
  s += `<path d="M50 61q-2.5 4.5 1 5.5" stroke="${shade}" stroke-width="1.3" fill="none" stroke-linecap="round"/>`;
  if (p.blush) s += `<circle cx="40" cy="65" r="3.2" fill="#e0705f" opacity=".35"/><circle cx="60" cy="65" r="3.2" fill="#e0705f" opacity=".35"/>`;
  const mouth = {
    smile: '<path d="M45 69q5 4 10 0" stroke="#7a3b2e" stroke-width="1.5" fill="none" stroke-linecap="round"/>',
    flat: '<path d="M46 70h8" stroke="#7a3b2e" stroke-width="1.5" stroke-linecap="round"/>',
    frown: '<path d="M45 71q5-3.5 10 0" stroke="#7a3b2e" stroke-width="1.5" fill="none" stroke-linecap="round"/>',
    grin: '<path d="M43 68q7 7 14 0Z" fill="#7a3b2e"/><path d="M44.5 68.6h11" stroke="#fff" stroke-width="1.4"/>',
    fangs: '<path d="M44 69q6 3 12 0" stroke="#5a1e22" stroke-width="1.6" fill="none"/><path d="M46 69.6l1 3 1-2.6M52 69.6l1 2.6 1-3" fill="#fff"/>',
    open: '<ellipse cx="50" cy="70" rx="3" ry="2.4" fill="#7a3b2e"/>',
  }[p.mouth];
  s += mouth;
  if (p.beard === 'long') s += `<path d="M40 70C42 80 46 92 50 96C54 92 58 80 60 70C56 74 44 74 40 70Z" fill="#e8e2d6"/><path d="M44 68q6-3 12 0" stroke="#e8e2d6" stroke-width="2.4" fill="none"/>`;
  if (p.beard === 'full') s += `<path d="M34 60C34 74 40 82 50 83C60 82 66 74 66 60C63 70 58 72 50 72C42 72 37 70 34 60Z" fill="${hairColor}"/>`;
  if (p.beard === 'stubble') s += `<path d="M37 66C40 75 60 75 63 66C60 73 40 73 37 66Z" fill="${hairColor}" opacity=".35"/>`;
  return s;
}

function hat(p: Person): string {
  const c = p.hatColor ?? '#2f3f63';
  switch (p.hat) {
    case 'nonla': return `<path d="M16 49L50 21L84 49Q50 56 16 49Z" fill="#dcc48d"/><path d="M27 46L50 23M38 48L50 23M50 49V23M62 48L50 23M73 46L50 23" stroke="#b79a5e" stroke-width=".9"/><path d="M16 49Q50 56 84 49" stroke="#a9874f" stroke-width="1.4" fill="none"/>`;
    case 'khanvan': return `<path d="M31 50C29 36 71 36 69 50C62 45 38 45 31 50Z" fill="${c}"/><path d="M32 45C40 40 60 40 68 45M33 41C42 37 58 37 67 41" stroke="#00000033" stroke-width="1.2" fill="none"/>`;
    case 'khanxep': return `<path d="M32 49C31 35 69 35 68 49L68 51C57 46 43 46 32 51Z" fill="${c}"/><path d="M32 45h36M33 41h34M36 38h28" stroke="#ffffff22" stroke-width="1.1"/>`;
    case 'hood': return `<path d="M26 66C24 40 36 30 50 30C64 30 76 40 74 66C70 50 62 44 50 44C38 44 30 50 26 66Z" fill="${c}"/>`;
    case 'canhchuon': return `<path d="M34 47C34 32 66 32 66 47Z" fill="${c}"/><path d="M34 45h32" stroke="#d8b46a" stroke-width="2"/><ellipse cx="25" cy="43" rx="9" ry="3.6" fill="${c}"/><ellipse cx="75" cy="43" rx="9" ry="3.6" fill="${c}"/><circle cx="50" cy="38" r="2.2" fill="#d8b46a"/>`;
    case 'helmet': return `<path d="M32 51C31 33 69 33 68 51L72 52L28 52Z" fill="${c}"/><path d="M50 31V22" stroke="#a8402f" stroke-width="3" stroke-linecap="round"/><path d="M30 51h40" stroke="#d8b46a" stroke-width="1.6"/>`;
    case 'furhat': return `<path d="M31 50C30 33 70 33 69 50Z" fill="${c}"/><path d="M29 50C33 45 67 45 71 50C71 54 29 54 29 50Z" fill="#d9c9ae"/>`;
    case 'crooked': return `<path d="M33 46L44 24L54 40L70 28L66 47Z" fill="${c}"/><circle cx="44" cy="24" r="3" fill="#d8b46a"/><circle cx="70" cy="28" r="3" fill="#d8b46a"/><path d="M33 46L66 47" stroke="#d8b46a" stroke-width="2"/>`;
    case 'scarf': return `<path d="M30 54C28 38 72 38 70 54C64 46 36 46 30 54Z" fill="${c}"/><path d="M66 50L74 60L68 62Z" fill="${c}"/>`;
    default: return '';
  }
}

function body(p: Person): string {
  return `<path d="M12 121C12 98 24 87 38 84L50 92L62 84C76 87 88 98 88 121Z" fill="${p.outfit}"/>`
    + `<path d="M38 84L50 104L62 84" stroke="${p.trim}" stroke-width="2.2" fill="none" stroke-linejoin="round"/>`
    + `<path d="M50 104L45 121" stroke="${p.trim}" stroke-width="1.6"/>`
    + `<path d="M25 102C26 110 27 116 27 121M75 102C74 110 73 116 73 121" stroke="#00000026" stroke-width="1.4" fill="none"/>`;
}

function person(p: Person): string {
  return (p.behind ?? '') + body(p) + head(p) + (p.face ?? '') + hat(p) + (p.front ?? '');
}

// A wolf's head on a cloaked body.
function wolfFigure(o: { fur: string; muzzle: string; cloak: string; trim: string; extra?: string; ears?: string; small?: boolean; scar?: boolean }): string {
  const scale = o.small ? 'translate(50 70) scale(.86) translate(-50 -70)' : '';
  return `<path d="M12 121C12 98 24 87 38 84L50 92L62 84C76 87 88 98 88 121Z" fill="${o.cloak}"/>`
    + `<path d="M30 86C38 92 62 92 70 86L66 98C58 102 42 102 34 98Z" fill="${o.trim}"/>`
    + `<g transform="${scale}">`
    + (o.ears ?? `<path d="M30 52L27 26L44 42ZM70 52L73 26L56 42Z" fill="${o.fur}"/><path d="M31 46L30 32L39 42ZM69 46L70 32L61 42Z" fill="#c98b7a"/>`)
    + `<path d="M29 58C28 44 38 38 50 38C62 38 72 44 71 58C71 72 62 84 50 88C38 84 29 72 29 58Z" fill="${o.fur}"/>`
    + `<path d="M29 60L36 66L32 72ZM71 60L64 66L68 72Z" fill="${o.fur}"/>`
    + `<path d="M41 64Q50 58 59 64Q59 79 50 84Q41 79 41 64Z" fill="${o.muzzle}"/>`
    + `<ellipse cx="50" cy="67" rx="4" ry="3" fill="${INK}"/>`
    + `<path d="M50 70V75M45 77Q50 80 55 77" stroke="${INK}" stroke-width="1.4" fill="none" stroke-linecap="round"/>`
    + `<path d="M37 55L46 58L38 60ZM63 55L54 58L62 60Z" fill="#ffb347"/><circle cx="41" cy="57.5" r="1" fill="${INK}"/><circle cx="59" cy="57.5" r="1" fill="${INK}"/>`
    + (o.scar ? `<path d="M58 44L63 60M57 48L62 47M59 53L64 52" stroke="#c98b7a" stroke-width="1.5" stroke-linecap="round"/>` : '')
    + '</g>' + (o.extra ?? '');
}

const tint: Record<Faction, [string, string]> = {
  VILLAGE: ['#cfe1d0', '#8fb79f'],
  WEREWOLF: ['#efc6bd', '#b86a62'],
  NEUTRAL: ['#ddd2ee', '#9c86c4'],
};

const portraits: Record<RoleId, () => string> = {
  VILLAGER: () => person({ skin: 1, outfit: '#5b4a33', trim: '#d8c08a', hair: 'short', hat: 'nonla', mouth: 'smile', blush: true,
    behind: '<path d="M78 120L86 30" stroke="#6d5440" stroke-width="3.5" stroke-linecap="round"/><path d="M80 30L94 26L92 36Z" fill="#8d8f93"/>' }),
  WEREWOLF: () => wolfFigure({ fur: '#4c4f5c', muzzle: '#8d8f99', cloak: '#2b2730', trim: '#7a2f35' }),
  WOLF_SEER: () => wolfFigure({ fur: '#4a4660', muzzle: '#8f8aa6', cloak: '#2f2a45', trim: '#6b5aa6',
    extra: '<path d="M34 48C30 30 70 30 66 48C60 40 40 40 34 48Z" fill="#2f2a45"/><path d="M50 40a5 5 0 1 0 3 9a6 6 0 0 1-3-9Z" fill="#e6d7ff"/>' }),
  WOLF_CUB: () => wolfFigure({ fur: '#8a7a6c', muzzle: '#d2c3b0', cloak: '#5c4a3d', trim: '#a8402f', small: true,
    ears: '<path d="M32 54L31 36L44 46ZM68 54L69 36L56 46Z" fill="#8a7a6c"/><path d="M33 50L33 40L40 46ZM67 50L67 40L60 46Z" fill="#d79a8a"/>',
    extra: '<path d="M30 90C40 96 60 96 70 90L72 97C60 103 40 103 28 97Z" fill="#c9503e"/>' }),
  BIG_BAD_WOLF: () => wolfFigure({ fur: '#2f3038', muzzle: '#6b6d78', cloak: '#1e1a1f', trim: '#a8402f', scar: true,
    extra: '<path d="M44 76l2 4 2-3.4M52 76.6l2 3.4 2-4" fill="#fff"/><path d="M14 98L24 90L30 100L38 92" stroke="#d8b46a" stroke-width="2" fill="none"/>' }),
  CURSED: () => person({ skin: 0, outfit: '#4d4a5a', trim: '#a39bbd', hair: 'short', hat: 'none', mouth: 'frown', brows: 'sad',
    behind: '<path d="M54 74C52 54 58 42 64 37L62 20L72 31L82 20L82 37C90 45 92 62 86 74Z" fill="#2b2733" opacity=".6"/><path d="M80 52l6 2-5 1.4Z" fill="#ffb347" opacity=".8"/>',
    face: '<path d="M50 38C60 38 67 46 66.5 58C66 70 60 76 50 76Z" fill="#3a3346" opacity=".45"/><path d="M54 57l7 2-6 1.5Z" fill="#ffb347"/>' }),
  DOPPELGANGER: () => person({ skin: 1, outfit: '#3d3550', trim: '#d8b46a', hair: 'short', hat: 'none', mouth: 'flat',
    face: '<path d="M50 38C40 38 33 45 33.5 57C34 68 40 76 50 76.5Z" fill="#f3ead8"/><path d="M40 57q3-2 6 0" stroke="#2a1d17" stroke-width="1.6" fill="none"/><path d="M50 38V77" stroke="#d8b46a" stroke-width="1"/>' }),
  CUPID: () => person({ skin: 0, outfit: '#c25b56', trim: '#f2d7b5', hair: 'tuft', hat: 'none', mouth: 'smile', blush: true,
    behind: '<path d="M22 74Q8 98 22 121" stroke="#8a5a36" stroke-width="3" fill="none"/><path d="M22 74L22 121" stroke="#f2d7b5" stroke-width="1"/>',
    front: '<path d="M22 98H66" stroke="#f2d7b5" stroke-width="2"/><path d="M66 94l7 4-7 4" fill="#e0544a"/><path d="M60 110C66 100 80 104 74 112C70 118 62 116 60 110Z" fill="#e0544a"/><path d="M28 116Q50 100 70 112" stroke="#e0544a" stroke-width="1" fill="none"/>' }),
  SEER: () => person({ skin: 0, outfit: '#3d4a7a', trim: '#d8b46a', hair: 'long', hairColor: '#c9c4bd', hat: 'khanvan', hatColor: '#4b3f78', mouth: 'flat', eyes: 'closed',
    face: '<path d="M46 47L50 43L54 47L50 51Z" fill="#d8b46a"/>',
    front: '<circle cx="50" cy="108" r="10" fill="#bfe3f2" opacity=".9"/><circle cx="47" cy="105" r="3" fill="#fff" opacity=".8"/><path d="M38 118h24" stroke="#d8b46a" stroke-width="3" stroke-linecap="round"/>' }),
  BODYGUARD: () => person({ skin: 2, outfit: '#40586a', trim: '#d8b46a', hair: 'short', hat: 'helmet', hatColor: '#4e5a63', mouth: 'flat', brows: 'stern',
    behind: '<path d="M84 120L84 24" stroke="#6d5440" stroke-width="3"/><path d="M84 14L88 26H80Z" fill="#9aa1a8"/>',
    front: '<path d="M14 92L34 86L36 108C34 116 24 120 22 120C18 118 14 110 14 92Z" fill="#7a2f35"/><path d="M25 92V114M18 102H32" stroke="#d8b46a" stroke-width="2"/>' }),
  WITCH: () => person({ skin: 1, outfit: '#2d4a3f', trim: '#a8402f', hair: 'long', hat: 'scarf', hatColor: '#3a2f45', mouth: 'smile', brows: 'raised',
    front: '<path d="M20 100C20 92 30 92 30 100C34 104 34 116 25 116C16 116 16 104 20 100Z" fill="#c9503e"/><path d="M23 92h4" stroke="#6d5440" stroke-width="3"/><path d="M70 100C70 92 80 92 80 100C84 104 84 116 75 116C66 116 66 104 70 100Z" fill="#4f8d5b"/><path d="M73 92h4" stroke="#6d5440" stroke-width="3"/>' }),
  HUNTER: () => person({ skin: 2, outfit: '#5e4a2e', trim: '#c9b48a', hair: 'short', hat: 'furhat', hatColor: '#6e5236', mouth: 'flat', brows: 'stern', beard: 'stubble',
    front: '<path d="M16 104H72" stroke="#c9945e" stroke-width="4.5" stroke-linecap="round"/><path d="M60 88Q76 104 60 120" stroke="#e2c08a" stroke-width="3" fill="none"/><path d="M60 88L60 120" stroke="#f5ecd8" stroke-width="1"/><path d="M72 101l7 3-7 3" fill="#d0d4d8"/>' }),
  TWINS: () => `<g transform="translate(-14 6) scale(.82)">${person({ skin: 0, outfit: '#3f6f8a', trim: '#f2d7b5', hair: 'bun', hat: 'none', mouth: 'smile', blush: true })}</g>`
    + `<g transform="translate(32 6) scale(.82)">${person({ skin: 0, outfit: '#3f6f8a', trim: '#f2d7b5', hair: 'bun', hat: 'none', mouth: 'smile', blush: true })}</g>`
    + '<path d="M40 104Q50 96 60 104" stroke="#e0544a" stroke-width="1.6" fill="none"/>',
  TOUGH_GUY: () => person({ skin: 2, outfit: '#6b3a2e', trim: '#d8c08a', hair: 'bald', hat: 'none', mouth: 'flat', brows: 'stern', beard: 'full', hairColor: '#2b1f19',
    face: '<path d="M55 46L63 50M56 50L62 46" stroke="#f2e6cf" stroke-width="2.4" stroke-linecap="round"/>',
    front: '<path d="M22 108C34 100 66 100 78 108L74 116C62 110 38 110 26 116Z" fill="#c98f62"/>' }),
  IDIOT: () => person({ skin: 0, outfit: '#7a6a2e', trim: '#c25b56', hair: 'short', hairColor: '#7a4a2a', hat: 'crooked', hatColor: '#c25b56', mouth: 'grin', brows: 'raised', blush: true }),
  PRINCE: () => person({ skin: 0, outfit: '#a8742a', trim: '#f5df9a', hair: 'short', hat: 'canhchuon', hatColor: '#1f1a22', mouth: 'flat',
    front: '<path d="M38 96h24M40 104h20" stroke="#f5df9a" stroke-width="1.4"/><circle cx="50" cy="112" r="4" fill="#a8402f"/><path d="M28 98Q34 92 38 100" stroke="#f5df9a" stroke-width="1.2" fill="none"/><path d="M72 98Q66 92 62 100" stroke="#f5df9a" stroke-width="1.2" fill="none"/>' }),
  MAYOR: () => person({ skin: 1, outfit: '#2b2a35', trim: '#d8b46a', hair: 'bald', hat: 'khanxep', hatColor: '#1c1b22', mouth: 'flat', beard: 'long', brows: 'calm', hairColor: '#e8e2d6',
    behind: '<path d="M84 121L80 40" stroke="#6d5440" stroke-width="3.5" stroke-linecap="round"/><path d="M74 42Q80 32 86 40" stroke="#6d5440" stroke-width="3.5" fill="none" stroke-linecap="round"/>' }),
  DRUNK: () => person({ skin: 1, outfit: '#5a5f3a', trim: '#d8c08a', hair: 'short', hat: 'none', mouth: 'grin', eyes: 'squint', blush: true, beard: 'stubble',
    face: '<circle cx="40" cy="65" r="4" fill="#e0544a" opacity=".45"/><circle cx="60" cy="65" r="4" fill="#e0544a" opacity=".45"/><circle cx="50" cy="64" r="2.5" fill="#e0544a" opacity=".5"/>',
    front: '<path d="M64 96C60 96 58 102 60 112C62 120 78 120 80 112C82 102 80 96 76 96Z" fill="#b8835a"/><path d="M66 96V88H74V96" fill="#b8835a"/><path d="M66 88h8" stroke="#6d5440" stroke-width="2"/><path d="M62 104h16" stroke="#8a5a36" stroke-width="1.4"/>' }),
  TANNER: () => person({ skin: 1, outfit: '#5c4f45', trim: '#8a6a4a', hair: 'short', hairColor: '#4a3a30', hat: 'none', mouth: 'frown', brows: 'sad',
    face: '<path d="M38 62q2 2 6 1M56 63q4 1 6-1" stroke="#96603e" stroke-width="1" fill="none"/>',
    front: '<path d="M32 96H68L72 121H28Z" fill="#8a5a36"/><path d="M36 96V90H64V96" stroke="#8a5a36" stroke-width="2" fill="none"/><path d="M42 106h16" stroke="#6d4430" stroke-width="1.2"/>' }),
  VAMPIRE: () => person({ skin: 0, outfit: '#1e1a22', trim: '#a8202e', hair: 'short', hat: 'none', mouth: 'fangs', brows: 'stern',
    behind: '<path d="M14 121L22 78L36 86L30 60L50 84L70 60L64 86L78 78L86 121Z" fill="#5a1420"/>',
    face: '<path d="M50 38C56 41 60 44 63 49C58 45 54 44 50 46C46 44 42 45 37 49C40 44 44 41 50 38Z" fill="#231915"/>' }),
  CULT_LEADER: () => person({ skin: 2, outfit: '#3b2a4a', trim: '#d8b46a', hair: 'short', hat: 'hood', hatColor: '#2b1f36', mouth: 'smile', eyes: 'squint', brows: 'stern',
    front: '<path d="M46 98h8v20h-8Z" fill="#efe3c6"/><path d="M50 98C46 92 48 88 50 84C52 88 54 92 50 98Z" fill="#ffb347"/><circle cx="50" cy="92" r="9" fill="#ffb347" opacity=".2"/>' }),
};

function svg(viewBox: string, className: string, inner: string): SVGSVGElement {
  const el = document.createElementNS(ns, 'svg');
  el.setAttribute('viewBox', viewBox);
  el.setAttribute('aria-hidden', 'true');
  el.setAttribute('class', className);
  // All markup comes from the fixed drawings above.
  el.innerHTML = inner;
  return el;
}

export function rolePortrait(role: RoleId, faction: Faction = ROLE_CATALOGUE[role].baseFaction): SVGSVGElement {
  const [light, dark] = tint[faction];
  const id = 'pv-' + role + '-' + faction;
  const back = `<defs><radialGradient id="${id}" cx=".5" cy=".42" r=".6"><stop offset="0" stop-color="${light}"/><stop offset="1" stop-color="${dark}"/></radialGradient>`
    + `<clipPath id="${id}-c"><rect x="2" y="2" width="96" height="116" rx="8"/></clipPath></defs>`
    + `<rect x="2" y="2" width="96" height="116" rx="8" fill="url(#${id})"/>`;
  return svg('0 0 100 120', 'portrait faction-' + faction, back + `<g clip-path="url(#${id}-c)">${portraits[role]()}</g>`
    + `<rect x="2" y="2" width="96" height="116" rx="8" fill="none" stroke="${dark}" stroke-width="1.5"/>`);
}

// Role-neutral villagers for the seats: look varies by seat number only.
const outfits = ['#2f3f63', '#6b3a2e', '#8a6a3a', '#2f5a55', '#4a3f3a', '#7a2f35', '#4b5a3a', '#5a4a6e'];
const trims = ['#d8c08a', '#e7d3a8', '#c9b48a'];
const looks: Pick<Person, 'hair' | 'hat' | 'hatColor' | 'beard' | 'hairColor'>[] = [
  { hair: 'short', hat: 'nonla' },
  { hair: 'long', hat: 'khanvan', hatColor: '#3b3350' },
  { hair: 'bald', hat: 'khanxep', hatColor: '#1c1b22', beard: 'stubble' },
  { hair: 'bun', hat: 'none' },
  { hair: 'short', hat: 'scarf', hatColor: '#7a2f35' },
  { hair: 'long', hat: 'khanvan', hatColor: '#6b3a2e' },
  { hair: 'short', hat: 'none', beard: 'stubble' },
  { hair: 'bun', hat: 'nonla' },
  { hair: 'tuft', hat: 'none' },
];

export function villagerFigure(seat: number): SVGSVGElement {
  const n = Math.max(0, seat);
  const look = looks[n % looks.length]!;
  const p: Person = { ...look, skin: (n * 2 + 1) % 3, outfit: outfits[(n * 3) % outfits.length]!, trim: trims[n % 3]!,
    mouth: n % 4 === 1 ? 'flat' : 'smile', blush: n % 2 === 0 };
  return svg('12 18 76 103', 'figure', person(p));
}
