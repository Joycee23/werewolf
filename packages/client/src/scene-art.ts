// Làng Sương Mù — a highland village in a karst valley: stilt houses with thatched roofs,
// rice terraces on the slopes, a banyan by the campfire, bamboo framing the foreground.
// All art is drawn here in code. Static layers are cached by scene.ts; animated parts
// (clouds, smoke, windows, lanterns, fog, wolves, fire) are painted per frame there.

export type Light = 'DAY' | 'DUSK' | 'NIGHT';
export type Brush = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export const fraction = (n: number) => n - Math.floor(n);
export const random = (n: number) => fraction(Math.sin(n * 41.93 + 4.27) * 7351.421);

export function disc(ctx: Brush, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function shape(ctx: Brush, color: string, ...points: [number, number][]): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fill();
}

interface Palette {
  sky: [string, string, string, string];
  karst: [string, string]; karstLight: string; mist: string;
  slope: [string, string]; terrace: [string, string, string]; terraceEdge: string; water: string;
  plateau: string; path: string; foreground: string; bamboo: [string, string]; leaf: string;
  wood: string; woodDark: string; wall: [string, string, string]; thatch: [string, string, string];
  thatchLine: string; glass: string; shade: string; banyan: [string, string, string]; trunk: string;
}

const palette: Record<Light, Palette> = {
  DAY: {
    sky: ['#6fa9c9', '#a7cfdc', '#e3ecdc', '#f6e7c4'],
    karst: ['#9bb7bd', '#7c9ea3'], karstLight: '#c4d6d4', mist: '#eef3eb',
    slope: ['#6f9a6a', '#5d8a5b'], terrace: ['#b6c96a', '#93b255', '#cdd385'], terraceEdge: '#e9edc1', water: '#cfe6e8',
    plateau: '#79a15e', path: '#d2b98b', foreground: '#2f5a3f', bamboo: ['#4f7d45', '#3d6a3a'], leaf: '#5f8f4a',
    wood: '#7a5538', woodDark: '#5a3d28', wall: ['#c9a56f', '#b88d5c', '#d4b47e'], thatch: ['#c8984f', '#b4833f', '#d6ab62'],
    thatchLine: '#8f6530', glass: '#4b3a2c', shade: '#2f402a3a', banyan: ['#4f7f45', '#3f6c3b', '#6a9a52'], trunk: '#6d5440',
  },
  DUSK: {
    sky: ['#2d335c', '#7d5378', '#d87e6f', '#f5b278'],
    karst: ['#7b6c88', '#5d5a77'], karstLight: '#b08a96', mist: '#e9c4b8',
    slope: ['#4d5a5e', '#434f55'], terrace: ['#8a7a5d', '#6f6b52', '#a08667'], terraceEdge: '#e8b493', water: '#e9a98a',
    plateau: '#4f5a4c', path: '#a98a74', foreground: '#1f2c33', bamboo: ['#33433f', '#2a3936'], leaf: '#3d4e46',
    wood: '#5b4038', woodDark: '#422e2b', wall: ['#9a7564', '#8a6858', '#a8826b'], thatch: ['#946c52', '#82604a', '#a77b5b'],
    thatchLine: '#5e4237', glass: '#3a2a2c', shade: '#1b1f3248', banyan: ['#3a4740', '#303d38', '#4a5848'], trunk: '#4a3a36',
  },
  NIGHT: {
    sky: ['#070d24', '#0f1c3d', '#1d2e55', '#33466c'],
    karst: ['#26365a', '#1c2b4b'], karstLight: '#3c5178', mist: '#9fb3cf',
    slope: ['#1c2c45', '#17263d'], terrace: ['#233650', '#1d2f48', '#29405a'], terraceEdge: '#5c7598', water: '#6f89b0',
    plateau: '#1a2b3d', path: '#3a4558', foreground: '#0a1522', bamboo: ['#12202e', '#0e1a26'], leaf: '#152536',
    wood: '#2b2a35', woodDark: '#1f1f2a', wall: ['#3a3846', '#34323f', '#403d4b'], thatch: ['#3c3646', '#36303f', '#463f50'],
    thatchLine: '#25222f', glass: '#151826', shade: '#05091a66', banyan: ['#142235', '#101c2c', '#1a2b40'], trunk: '#241f2a',
  },
};

export interface House { x: number; y: number; scale: number; color: number; flip: number }
export type Ridge = (x: number) => number;

// Ground lines as a fraction of height. [0] far karst base, [1] terraced slope (wolf ridge peak near 0.79),
// [2] village plateau, [3] foreground.
export const ridges: Ridge[] = [
  (x: number) => .56 + .02 * Math.sin(x * 7 + 1),
  (x: number) => .64 + .035 * Math.sin(x * 6 + 4) - .17 * Math.exp(-((x - .79) ** 2) / .02) - .08 * Math.exp(-((x - .12) ** 2) / .03),
  (x: number) => .70 + .022 * Math.sin(x * 9 - 1) + .014 * Math.cos(x * 17),
  (x: number) => .93 + .03 * Math.cos(x * 7 + 3) - .04 * Math.cos(x * 13),
];

export function sky(ctx: Brush, w: number, h: number, light: Light): void {
  const [top, upper, lower, horizon] = palette[light].sky;
  const wash = ctx.createLinearGradient(0, 0, 0, h * .66);
  wash.addColorStop(0, top);
  wash.addColorStop(.42, upper);
  wash.addColorStop(.78, lower);
  wash.addColorStop(1, horizon);
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, w, h);
  if (light === 'DUSK') {
    const glow = ctx.createRadialGradient(w * .74, h * .5, 0, w * .74, h * .5, Math.max(w * .55, h * .45));
    glow.addColorStop(0, '#ffd29acc');
    glow.addColorStop(.4, '#f3926f55');
    glow.addColorStop(1, '#f3926f00');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
  }
  if (light === 'NIGHT') {
    // A faint band of the Milky Way, baked into the sky layer.
    ctx.save();
    ctx.translate(w * .5, h * .2);
    ctx.rotate(-.32);
    const band = ctx.createLinearGradient(0, -h * .09, 0, h * .09);
    band.addColorStop(0, '#9fb6ff00');
    band.addColorStop(.5, '#9fb6ff1c');
    band.addColorStop(1, '#9fb6ff00');
    ctx.fillStyle = band;
    ctx.fillRect(-w, -h * .09, w * 2, h * .18);
    ctx.fillStyle = '#e8eeff';
    for (let i = 0; i < 260; i++) {
      ctx.globalAlpha = .1 + random(i + 900) * .35;
      const x = (random(i + 500) - .5) * w * 1.6;
      const y = (random(i + 700) - .5) * h * .16 * (1 + random(i) * .6);
      ctx.fillRect(x, y, .9, .9);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }
}

function ground(ctx: Brush, w: number, h: number, ridge: Ridge, color: string | CanvasGradient): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-24, h + 1);
  for (let i = -2; i <= 82; i++) ctx.lineTo(w * i / 80, h * ridge(i / 80));
  ctx.lineTo(w + 24, h + 1);
  ctx.closePath();
  ctx.fill();
}

// Limestone karst towers: steep sides, rounded shoulders, a lit face toward the sky.
function karst(ctx: Brush, x: number, base: number, width: number, height: number, seed: number, p: Palette, shadeIndex: 0 | 1): void {
  const top = base - height;
  const lean = (random(seed) - .5) * width * .3;
  ctx.fillStyle = p.karst[shadeIndex];
  ctx.beginPath();
  ctx.moveTo(x - width * .62, base);
  ctx.bezierCurveTo(x - width * .58, base - height * .45, x - width * .55 + lean, top + height * .12, x - width * .22 + lean, top + height * .02);
  ctx.bezierCurveTo(x - width * .05 + lean, top - height * .04, x + width * .2 + lean, top - height * .02, x + width * .34 + lean, top + height * .1);
  ctx.bezierCurveTo(x + width * .52, top + height * .3, x + width * .56, base - height * .4, x + width * .64, base);
  ctx.closePath();
  ctx.fill();
  // Lit flank.
  ctx.fillStyle = p.karstLight;
  ctx.globalAlpha = .35;
  ctx.beginPath();
  ctx.moveTo(x - width * .22 + lean, top + height * .02);
  ctx.bezierCurveTo(x - width * .05 + lean, top - height * .04, x + width * .1 + lean, top, x + width * .02 + lean, top + height * .2);
  ctx.bezierCurveTo(x - width * .12, top + height * .5, x - width * .3, base - height * .25, x - width * .4, base);
  ctx.lineTo(x - width * .55, base);
  ctx.bezierCurveTo(x - width * .55 + lean, top + height * .2, x - width * .4 + lean, top + height * .06, x - width * .22 + lean, top + height * .02);
  ctx.fill();
  ctx.globalAlpha = 1;
  // Scrub on the tops.
  ctx.fillStyle = p.slope[1];
  ctx.globalAlpha = .55;
  for (let i = 0; i < 6; i++) {
    disc(ctx, x - width * .18 + lean + random(seed + i) * width * .45, top + height * (.02 + random(seed + i + 9) * .08), width * (.03 + random(seed + i + 4) * .03));
  }
  ctx.globalAlpha = 1;
}

function mistBand(ctx: Brush, w: number, y: number, thickness: number, color: string, alpha: number): void {
  const band = ctx.createLinearGradient(0, y - thickness, 0, y + thickness);
  band.addColorStop(0, color + '00');
  band.addColorStop(.5, color + Math.round(alpha * 255).toString(16).padStart(2, '0'));
  band.addColorStop(1, color + '00');
  ctx.fillStyle = band;
  ctx.fillRect(-24, y - thickness, w + 48, thickness * 2);
}

function bambooClump(ctx: Brush, x: number, y: number, size: number, dir: 1 | -1, p: Palette, seed: number): void {
  ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const bend = dir * (.15 + random(seed + i) * .35) * size;
    const height = size * (.75 + random(seed + i + 20) * .5);
    const sx = x + (i - 3) * size * .045;
    ctx.strokeStyle = p.bamboo[i % 2]!;
    ctx.lineWidth = Math.max(2, size * .028);
    ctx.beginPath();
    ctx.moveTo(sx, y);
    ctx.quadraticCurveTo(sx + bend * .2, y - height * .6, sx + bend, y - height);
    ctx.stroke();
    // Leaf sprays along the upper stalk.
    ctx.fillStyle = p.leaf;
    for (let k = 0; k < 5; k++) {
      const t = .45 + k * .12;
      const lx = sx + bend * t * t;
      const ly = y - height * t;
      for (const side of [-1, 1]) {
        const len = size * (.1 + random(seed + i * 7 + k) * .06);
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.quadraticCurveTo(lx + side * len * .6, ly - len * .25, lx + side * len, ly + len * .15);
        ctx.quadraticCurveTo(lx + side * len * .5, ly + len * .05, lx, ly);
        ctx.fill();
      }
    }
  }
}

function bananaPlant(ctx: Brush, x: number, y: number, size: number, p: Palette, seed: number): void {
  ctx.fillStyle = p.bamboo[1];
  ctx.fillRect(x - size * .03, y - size * .45, size * .06, size * .45);
  ctx.fillStyle = p.leaf;
  for (let i = 0; i < 6; i++) {
    const angle = -Math.PI / 2 + (i - 2.5) * .45 + (random(seed + i) - .5) * .2;
    const len = size * (.45 + random(seed + i + 3) * .2);
    ctx.save();
    ctx.translate(x, y - size * .45);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * .5, -len * .16, len, len * .08);
    ctx.quadraticCurveTo(len * .5, len * .1, 0, 0);
    ctx.fill();
    ctx.restore();
  }
}

function terraces(ctx: Brush, w: number, h: number, p: Palette, ridge: Ridge, from: number, to: number, rows: number, depth: number): void {
  // Contour strips that follow the slope, each with a bright lip of water.
  for (let r = 0; r < rows; r++) {
    const off = .012 + r * depth;
    ctx.fillStyle = p.terrace[r % 3]!;
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const x = from + (to - from) * i / 40;
      ctx.lineTo(w * x, h * (ridge(x) + off));
    }
    for (let i = 40; i >= 0; i--) {
      const x = from + (to - from) * i / 40;
      ctx.lineTo(w * x, h * (ridge(x) + off + depth * .92));
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = p.terraceEdge;
    ctx.globalAlpha = .55;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const x = from + (to - from) * i / 40;
      ctx.lineTo(w * x, h * (ridge(x) + off));
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

export function landscape(ctx: Brush, w: number, h: number, light: Light, layer: number): void {
  const p = palette[light];
  const ridge = ridges[layer]!;
  if (layer === 0) {
    // Two rows of karst towers: a pale far row half lost in haze, then a nearer, darker row.
    const base = h * ridge(.5);
    const far: [number, number, number][] = [[.02, .07, .2], [.11, .06, .27], [.2, .08, .17], [.33, .05, .24], [.47, .08, .3], [.6, .06, .2], [.71, .07, .26], [.9, .06, .22], [.99, .07, .29]];
    for (const [i, [x, width, height]] of far.entries()) karst(ctx, w * x, base, w * width, h * height, i * 13 + 1, p, 0);
    mistBand(ctx, w, base - h * .06, h * .09, p.mist, light === 'NIGHT' ? .3 : .55);
    const near: [number, number, number][] = [[.06, .09, .22], [.26, .1, .3], [.4, .07, .16], [.55, .09, .21], [.8, .1, .34], [.95, .08, .18]];
    for (const [i, [x, width, height]] of near.entries()) karst(ctx, w * x, base + h * .03, w * width, h * height, i * 17 + 5, p, 1);
    ground(ctx, w, h, ridge, p.karst[1]);
    mistBand(ctx, w, base, h * .06, p.mist, light === 'NIGHT' ? .35 : .7);
    return;
  }
  if (layer === 1) {
    const slope = ctx.createLinearGradient(0, h * .45, 0, h * .8);
    slope.addColorStop(0, p.slope[0]);
    slope.addColorStop(1, p.slope[1]);
    ground(ctx, w, h, ridge, slope);
    terraces(ctx, w, h, p, ridge, .0, .34, 6, .016);
    terraces(ctx, w, h, p, ridge, .6, 1.02, 6, .016);
    // Sparse trees on the wolf ridge, leaving the crest open for the silhouettes.
    ctx.fillStyle = p.bamboo[1];
    for (let i = 0; i < 24; i++) {
      const x = random(i + 40);
      if (x > .7 && x < .88) continue;
      const y = h * ridge(x) + 4;
      const s = 6 + random(i + 80) * 8;
      ctx.beginPath();
      ctx.ellipse(w * x, y - s, s * .7, s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }
  if (layer === 2) {
    // The village plateau itself is drawn by village().
    return;
  }
  // Foreground: dark ground with bamboo and banana leaves framing the edges.
  ground(ctx, w, h, ridge, p.foreground);
  const size = Math.min(260, Math.max(130, h * .34));
  bambooClump(ctx, w * .03, h * ridge(.03) + 8, size, 1, p, 3);
  bambooClump(ctx, w * .97, h * ridge(.97) + 8, size * .92, -1, p, 11);
  bananaPlant(ctx, w * .14, h * ridge(.14) + 10, size * .55, p, 5);
  bananaPlant(ctx, w * .88, h * ridge(.88) + 10, size * .5, p, 9);
}

function banyan(ctx: Brush, x: number, y: number, size: number, p: Palette): void {
  // Trunk with aerial roots.
  ctx.fillStyle = p.trunk;
  ctx.beginPath();
  ctx.moveTo(x - size * .12, y);
  ctx.bezierCurveTo(x - size * .08, y - size * .25, x - size * .1, y - size * .45, x - size * .02, y - size * .6);
  ctx.lineTo(x + size * .06, y - size * .6);
  ctx.bezierCurveTo(x + size * .1, y - size * .4, x + size * .08, y - size * .2, x + size * .16, y);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = p.trunk;
  ctx.lineWidth = Math.max(1, size * .012);
  ctx.beginPath();
  for (let i = 0; i < 9; i++) {
    const rx = x + (i - 4) * size * .07;
    ctx.moveTo(rx, y - size * .5);
    ctx.quadraticCurveTo(rx + (random(i + 60) - .5) * size * .05, y - size * .25, rx + (random(i + 61) - .5) * size * .04, y);
  }
  ctx.stroke();
  // Canopy: clustered leaf masses in a broad, flattened crown, darker underneath.
  const cy = y - size * .72;
  for (let pass = 0; pass < 3; pass++) {
    ctx.fillStyle = p.banyan[pass === 0 ? 1 : pass === 1 ? 0 : 2];
    const count = pass === 2 ? 14 : 30;
    for (let i = 0; i < count; i++) {
      const a = random(i * 3 + pass * 101) * Math.PI * 2;
      const r = Math.sqrt(random(i * 3 + 1 + pass * 101));
      const dx = Math.cos(a) * r * size * .62;
      let dy = Math.sin(a) * r * size * .2;
      if (pass === 1) dy -= size * .05;
      if (pass === 2) dy = -Math.abs(dy) - size * .1;
      const radius = size * (pass === 2 ? .06 : .1) * (.7 + random(i + pass * 7 + 300) * .6);
      ctx.beginPath();
      ctx.ellipse(x + dx - (pass === 2 ? size * .1 : 0), cy + dy + (pass === 0 ? size * .06 : 0), radius * 1.3, radius, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function village(ctx: Brush, w: number, h: number, light: Light, houses: House[]): void {
  const p = palette[light];
  const ridge = ridges[2]!;
  ground(ctx, w, h, ridge, p.plateau);
  // Lower terraces stepping down from the plateau edges.
  terraces(ctx, w, h, p, ridge, -.02, .2, 4, .022);
  terraces(ctx, w, h, p, ridge, .8, 1.02, 4, .022);
  // Footpath winding down to the campfire clearing.
  ctx.fillStyle = p.path;
  ctx.beginPath();
  ctx.moveTo(w * .53, h * .7);
  ctx.bezierCurveTo(w * .7, h * .76, w * .36, h * .84, w * .47, h);
  ctx.lineTo(w * .66, h);
  ctx.bezierCurveTo(w * .46, h * .86, w * .84, h * .77, w * .56, h * .7);
  ctx.closePath();
  ctx.fill();
  banyan(ctx, w * .36, h * (ridge(.36) + .02), Math.min(240, Math.max(120, h * .3)), p);
  for (const house of houses) stiltHouse(ctx, house, p);
}

// Stilt house, local units: ground at y=0, about 80 wide and 66 tall.
// scene.ts lights the windows at x=-20 and x=9 (y=-28, 10x8) and the lantern at (34,-33),
// and puffs smoke from the roof at (0,-64).
function stiltHouse(ctx: Brush, { x, y, scale: s, color, flip }: House, p: Palette): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s * flip, s);
  ctx.fillStyle = p.shade;
  ctx.beginPath();
  ctx.ellipse(2, 1, 40, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Stilts and ladder.
  ctx.fillStyle = p.woodDark;
  for (const px of [-27, -10, 8, 25]) ctx.fillRect(px - 1.6, -14, 3.2, 14);
  ctx.strokeStyle = p.wood;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-38, 0); ctx.lineTo(-31, -14);
  ctx.moveTo(-33, 0); ctx.lineTo(-26, -14);
  for (let r = 1; r < 4; r++) { ctx.moveTo(-38 + r * 1.75, -r * 3.5); ctx.lineTo(-33 + r * 1.75, -r * 3.5); }
  ctx.stroke();
  // Floor, walls, veranda rail.
  ctx.fillStyle = p.wood;
  ctx.fillRect(-33, -16, 66, 3);
  shape(ctx, p.wall[color % 3]!, [-28, -16], [28, -16], [28, -37], [-28, -37]);
  ctx.strokeStyle = p.thatchLine;
  ctx.globalAlpha = .35;
  ctx.lineWidth = .8;
  ctx.beginPath();
  for (let vx = -26; vx < 28; vx += 4) { ctx.moveTo(vx, -16); ctx.lineTo(vx, -37); }
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = p.woodDark;
  ctx.fillRect(-3, -31, 8, 15);
  for (const wx of [-20, 9]) {
    ctx.fillStyle = p.woodDark;
    ctx.fillRect(wx - 1, -29, 12, 10);
    ctx.fillStyle = p.glass;
    ctx.fillRect(wx, -28, 10, 8);
  }
  // Thatched roof with flared eaves and a dark ridge cap.
  ctx.fillStyle = p.thatch[color % 3]!;
  ctx.beginPath();
  ctx.moveTo(-44, -33);
  ctx.quadraticCurveTo(-36, -36, -30, -46);
  ctx.lineTo(-17, -64);
  ctx.lineTo(17, -64);
  ctx.lineTo(30, -46);
  ctx.quadraticCurveTo(36, -36, 44, -33);
  ctx.quadraticCurveTo(0, -38, -44, -33);
  ctx.fill();
  ctx.strokeStyle = p.thatchLine;
  ctx.lineWidth = .9;
  ctx.globalAlpha = .6;
  ctx.beginPath();
  for (let i = 0; i < 11; i++) {
    const tx = -36 + i * 7.2;
    ctx.moveTo(tx * .45, -63);
    ctx.lineTo(tx, -36);
  }
  ctx.moveTo(-38, -40); ctx.quadraticCurveTo(0, -44, 38, -40);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = p.thatchLine;
  ctx.fillRect(-18, -66, 36, 3);
  // Lantern on the eave.
  ctx.strokeStyle = p.woodDark;
  ctx.lineWidth = .8;
  ctx.beginPath();
  ctx.moveTo(34, -36); ctx.lineTo(34, -36.5);
  ctx.stroke();
  ctx.fillStyle = '#a8402f';
  ctx.beginPath();
  ctx.ellipse(34, -33, 3, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function wolf(ctx: Brush, x: number, y: number, size: number, raise: number, opacity: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.globalAlpha *= opacity;
  ctx.fillStyle = '#060b1a';
  // Body sitting on its haunches, tail curled around the feet.
  ctx.beginPath();
  ctx.moveTo(-22, 0);
  ctx.quadraticCurveTo(-30, -2, -34, -8);
  ctx.quadraticCurveTo(-30, -6, -22, -6);
  ctx.bezierCurveTo(-24, -18, -18, -30, -6, -34);
  ctx.bezierCurveTo(2, -40, 8, -42, 12, -40);
  ctx.lineTo(14, -26);
  ctx.quadraticCurveTo(12, -12, 16, 0);
  ctx.lineTo(10, 0);
  ctx.lineTo(8, -10);
  ctx.lineTo(4, 0);
  ctx.closePath();
  ctx.fill();
  // Head and muzzle tilt up when howling.
  ctx.translate(10, -38);
  ctx.rotate(-raise * .9);
  ctx.beginPath();
  ctx.moveTo(-6, 2);
  ctx.lineTo(-4, -8);
  ctx.lineTo(-2, -15);
  ctx.lineTo(1, -9);
  ctx.lineTo(4, -12);
  ctx.lineTo(6, -7);
  ctx.lineTo(16, -5);
  ctx.lineTo(17, -2);
  ctx.lineTo(8, 1);
  ctx.lineTo(4, 6);
  ctx.closePath();
  ctx.fill();
  if (raise > .1) {
    ctx.fillStyle = '#ffcf87';
    disc(ctx, 4, -6, .9);
  }
  ctx.restore();
}
