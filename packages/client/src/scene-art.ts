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
  ctx.fill();
}

const palette = {
  DAY: {
    sky: ['#70b1ce', '#cce3d5', '#f9d195'], mountain: ['#698fa4', '#4c7d88', '#315d66'],
    pine: ['#537a7c', '#365f65', '#224b4c'], valley: '#577b62', foreground: '#284e46',
    field: ['#a7a56b', '#819351', '#bc9e65'], track: '#c0a389', wood: '#594c38',
    walls: ['#e5b076', '#d98d72', '#9cb6a7', '#e2c688'], roof: ['#865947', '#5d5b58', '#52686b'],
    shade: '#493e3c42', trim: '#ffe2b995', glass: '#445a5b', linen: ['#f4dea9', '#ba6857', '#e4b4a0'],
  },
  DUSK: {
    sky: ['#424568', '#bd747b', '#f6ad77'], mountain: ['#686783', '#4e566f', '#354b5e'],
    pine: ['#53586f', '#3c4b60', '#2b4254'], valley: '#505e56', foreground: '#243c43',
    field: ['#777253', '#647355', '#8b735c'], track: '#998071', wood: '#514744',
    walls: ['#ba896c', '#aa786c', '#789395', '#ac9676'], roof: ['#684c51', '#514b59', '#465360'],
    shade: '#272f444f', trim: '#f7c6a076', glass: '#54454b', linen: ['#d4b086', '#9c6864', '#cc9381'],
  },
  NIGHT: {
    sky: ['#0b142d', '#182a49', '#45526e'], mountain: ['#344563', '#233953', '#1b2e47'],
    pine: ['#293a56', '#21334c', '#17283f'], valley: '#273b48', foreground: '#142932',
    field: ['#3b4b4d', '#30494b', '#444d53'], track: '#4b4e5a', wood: '#2e3b45',
    walls: ['#655b60', '#574e5d', '#455e69', '#626065'], roof: ['#3e374a', '#303b4e', '#34495b'],
    shade: '#0d1a3060', trim: '#a1a9ae42', glass: '#17283b', linen: ['#6e7880', '#6c565e', '#7d6572'],
  },
};

export interface House { x: number; y: number; scale: number; color: number; flip: number }
export type Ridge = (x: number) => number;
export const ridges = [
  (x: number) => .52 + .05 * Math.sin(x * 8 + 1) - .18 * Math.exp(-((x - .18) ** 2) / .018),
  (x: number) => .63 + .04 * Math.sin(x * 9 + 4) - .19 * Math.exp(-((x - .79) ** 2) / .022),
  (x: number) => .68 + .034 * Math.sin(x * 9 - 1) + .022 * Math.cos(x * 18),
  (x: number) => .91 + .032 * Math.cos(x * 8 + 3) - .045 * Math.cos(x * 15),
];

export function sky(ctx: Brush, w: number, h: number, light: Light): void {
  const colors = palette[light].sky;
  const wash = ctx.createLinearGradient(0, 0, 0, h * .72);
  wash.addColorStop(0, colors[0]!);
  wash.addColorStop(.54, colors[1]!);
  wash.addColorStop(1, colors[2]!);
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, w, h);
  if (light === 'DUSK') {
    const glow = ctx.createRadialGradient(w * .72, h * .46, 0, w * .72, h * .46, Math.max(w * .48, h * .36));
    glow.addColorStop(0, '#ffc98bbf');
    glow.addColorStop(1, '#ff9b7600');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
  }
}

function ground(ctx: Brush, w: number, h: number, ridge: Ridge, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-24, h + 1);
  for (let i = -2; i <= 82; i++) ctx.lineTo(w * i / 80, h * ridge(i / 80));
  ctx.lineTo(w + 24, h + 1);
  ctx.fill();
}

function pine(ctx: Brush, x: number, y: number, size: number, seed: number): void {
  const lean = (random(seed) - .5) * size * .21;
  ctx.moveTo(x - size * .04, y + 2);
  ctx.lineTo(x - size * .04, y - size * .19);
  for (let i = 0; i < 4; i++) {
    const spread = size * (.25 - i * .046);
    const level = y - size * (.16 + i * .18);
    const center = x + lean * i / 4;
    ctx.lineTo(center - spread, level);
    ctx.quadraticCurveTo(center - spread * .46, level - size * .08, center - spread * .35, level - size * .205);
  }
  ctx.lineTo(x + lean, y - size);
  for (let i = 3; i >= 0; i--) {
    const spread = size * (.25 - i * .046);
    const level = y - size * (.16 + i * .18);
    const center = x + lean * i / 4;
    ctx.quadraticCurveTo(center + spread * .5, level - size * .10, center + spread, level);
    ctx.lineTo(center + spread * .36, level - size * .025);
  }
  ctx.lineTo(x + size * .05, y + 2);
  ctx.closePath();
}

export function landscape(ctx: Brush, w: number, h: number, light: Light, layer: number): void {
  const colors = palette[light];
  const ridge = ridges[layer]!;
  ground(ctx, w, h, ridge, colors.mountain[layer] ?? colors.foreground);
  if (layer < 2) {
    const peak = layer === 0 ? .18 : .79;
    shape(ctx, colors.pine[layer]!, [w * peak, h * ridge(peak)], [w * (peak + .055), h * (ridge(peak) + .082)],
      [w * (peak + .09), h * (ridge(peak) + .096)], [w * (peak + .18), h * ridge(peak + .18)],
      [w * (peak + .22), h * (ridge(peak + .22) + .12)], [w * (peak - .1), h * (ridge(peak) + .26)]);
  }
  ctx.fillStyle = colors.pine[Math.min(layer, 2)]!;
  ctx.beginPath();
  const count = Math.ceil(w / (layer === 3 ? 102 : 19));
  for (let i = -1; i <= count + 1; i++) {
    const seed = layer * 100 + i;
    const x = (i + random(seed) * .8) / count;
    // Keep the village and the wolf ridge open.
    if ((layer === 1 && x > .58 && x < .91) || (layer === 2 && x > .05 && x < .94)
      || (layer === 3 && x > .17 && x < .86)) continue;
    const size = (layer === 3 ? 82 : 13 + layer * 12) * (.67 + random(seed + 302) * .9);
    pine(ctx, w * x, h * ridge(x) + 6 + 9 * random(seed + 31), size, seed);
  }
  ctx.fill();
}

export function village(ctx: Brush, w: number, h: number, light: Light, houses: House[]): void {
  const colors = palette[light];
  const ridge = ridges[2]!;
  ground(ctx, w, h, ridge, colors.valley);
  ctx.fillStyle = colors.track;
  ctx.beginPath();
  ctx.moveTo(w * .54, h * .68);
  ctx.bezierCurveTo(w * .82, h * .73, w * .30, h * .84, w * .45, h);
  ctx.lineTo(w * .72, h);
  ctx.bezierCurveTo(w * .4, h * .85, w * .96, h * .77, w * .55, h * .68);
  ctx.fill();
  for (const [i, side] of [.02, .17, .67, .82].entries()) {
    const y = (ridge(side) + .105 + i % 2 * .027) * h;
    const x = side * w;
    const width = w * .155;
    shape(ctx, colors.field[i % 3]!, [x + width * .18, y], [x + width, y - h * .01],
      [x + width * .86, y + h * .105], [x - width * .08, y + h * .076]);
    ctx.strokeStyle = colors.shade;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let j = 1; j < 7; j++) {
      const row = j / 7;
      ctx.moveTo(x + width * (.19 - row * .23), y + h * row * .079);
      ctx.quadraticCurveTo(x + width * .62, y + h * row * .061, x + width * (1 - row * .14), y + h * (-.01 + row * .115));
    }
    ctx.stroke();
    const fenceY = y + h * .065;
    ctx.strokeStyle = colors.wood;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let j = 0; j < 7; j++) {
      const px = x + width * j / 7;
      ctx.moveTo(px, fenceY + j * 1.7); ctx.lineTo(px, fenceY - 14 + j * 1.7);
    }
    for (const rail of [4, 10]) {
      ctx.moveTo(x, fenceY - rail); ctx.lineTo(x + width * 6 / 7, fenceY + 10.2 - rail);
    }
    ctx.stroke();
  }
  for (const [i, house] of houses.entries()) {
    cottage(ctx, house, light);
    if (i % 3 === 0) laundry(ctx, house, light);
  }
}

function cottage(ctx: Brush, { x, y, scale: s, color, flip }: House, light: Light): void {
  const p = palette[light];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s * flip, s);
  ctx.fillStyle = p.shade;
  ctx.beginPath();
  ctx.ellipse(4, 2, 37, 7, -.08, 0, Math.PI * 2);
  ctx.fill();
  shape(ctx, p.walls[color]!, [-29, -27], [22, -30], [22, -2], [-29, 1]);
  shape(ctx, p.walls[color]!, [22, -30], [35, -23], [35, -5], [22, -2]);
  shape(ctx, p.shade, [22, -30], [35, -23], [35, -5], [22, -2]);
  ctx.fillStyle = p.wood;
  ctx.fillRect(11, -54, 8, 21);
  ctx.fillStyle = p.trim;
  ctx.fillRect(10, -55, 10, 3);
  shape(ctx, p.roof[color % 3]!, [-35, -26], [-8, -52], [12, -50], [40, -24], [24, -27]);
  shape(ctx, p.trim, [-35, -26], [24, -29], [40, -24], [24, -25], [-35, -24]);
  ctx.strokeStyle = p.shade;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-27, -33); ctx.lineTo(30, -34);
  ctx.moveTo(-21, -40); ctx.lineTo(24, -41);
  ctx.stroke();
  ctx.fillStyle = p.wood;
  ctx.fillRect(-7, -18, 11, 18);
  ctx.fillStyle = p.trim;
  disc(ctx, 1, -8, 1);
  for (const windowX of [-23, 9]) {
    ctx.fillStyle = p.trim;
    ctx.fillRect(windowX - 1, -20, 11, 10);
    ctx.fillStyle = p.glass;
    ctx.fillRect(windowX, -19, 9, 8);
  }
  ctx.restore();
}

function laundry(ctx: Brush, { x, y, scale: s, flip }: House, light: Light): void {
  const p = palette[light];
  ctx.save();
  ctx.translate(x - flip * s * 28, y + s * 9);
  ctx.scale(s * flip, s);
  ctx.strokeStyle = p.wood;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-43, 2); ctx.lineTo(-43, -18);
  ctx.quadraticCurveTo(-26, -10, -9, -18);
  ctx.lineTo(-9, 1);
  ctx.stroke();
  for (const [i, left] of [-39, -29, -19].entries()) {
    shape(ctx, p.linen[i]!, [left, -16], [left + 7, -15], [left + 8, -7 - 3 * (i % 2)], [left, -7 - 2 * i]);
  }
  ctx.restore();
}

export function wolf(ctx: Brush, x: number, y: number, size: number, raise: number, opacity: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.globalAlpha *= opacity;
  ctx.fillStyle = '#101c32';
  ctx.beginPath();
  ctx.moveTo(-16, -24); ctx.quadraticCurveTo(-26, -26, -38, -14);
  ctx.quadraticCurveTo(-42, -11, -49, -13); ctx.quadraticCurveTo(-43, -7, -35, -10);
  ctx.lineTo(-23, -16); ctx.lineTo(-19, -11); ctx.lineTo(-21, -2); ctx.lineTo(-14, -1);
  ctx.lineTo(-12, -6); ctx.lineTo(-9, -8); ctx.lineTo(-7, 0); ctx.lineTo(-1, 0);
  ctx.lineTo(-3, -5); ctx.lineTo(-2, -14); ctx.quadraticCurveTo(8, -11, 13, -16);
  ctx.lineTo(14, -3); ctx.lineTo(11, 0); ctx.lineTo(19, 0); ctx.lineTo(22, -14);
  ctx.lineTo(24, -6); ctx.lineTo(24, 0); ctx.lineTo(30, 0); ctx.lineTo(28, -6);
  ctx.lineTo(28, -22); ctx.lineTo(26, -32); ctx.quadraticCurveTo(17, -35, 9, -27);
  ctx.quadraticCurveTo(-5, -23, -16, -24);
  ctx.fill();
  ctx.translate(22, -23);
  ctx.rotate(-raise);
  ctx.beginPath();
  ctx.moveTo(-12, -4); ctx.lineTo(-2, -13); ctx.lineTo(-5, -23); ctx.lineTo(3, -18);
  ctx.lineTo(8, -16); ctx.lineTo(13, -14); ctx.lineTo(16, -9); ctx.lineTo(26, -8);
  ctx.lineTo(25, -4); ctx.lineTo(15, -1); ctx.lineTo(6, 6); ctx.lineTo(-4, 8); ctx.fill();
  if (raise > .1) {
    ctx.fillStyle = '#e7bd88';
    disc(ctx, 12, -11, 1.05);
  }
  ctx.restore();
}
