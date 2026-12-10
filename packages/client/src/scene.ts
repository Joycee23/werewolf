import { disc, fraction, landscape, random, ridges, sky, village, wolf } from './scene-art.js';
import type { Brush, House, Light } from './scene-art.js';

type Canvas = HTMLCanvasElement | OffscreenCanvas;
type SceneMode = Light | 'DEAD';
type Blend = [number, number, number];
type Layer = { image: Canvas; top: number };
const lights: Light[] = ['DAY', 'DUSK', 'NIGHT'];
const colors: Record<Light, Blend> = { DAY: [1, 0, 0], DUSK: [0, 1, 0], NIGHT: [0, 0, 1] };
const particles = Array.from({ length: 74 }, (_, i) => [random(i * 3), random(i * 3 + 1), random(i * 3 + 2)] as const);
const sparks = particles.slice(0, 18);
const fireflies = particles.slice(0, 23);
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const ease = (value: number) => { const t = clamp(value); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function surface(width: number, height: number): { image: Canvas; ctx: Brush } {
  if (typeof OffscreenCanvas !== 'undefined') {
    const image = new OffscreenCanvas(width, height);
    return { image, ctx: image.getContext('2d')! };
  }
  const image = document.createElement('canvas');
  image.width = width;
  image.height = height;
  return { image, ctx: image.getContext('2d')! };
}

export class VillageScene {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly motion = matchMedia('(prefers-reduced-motion: reduce)');
  private width = 1;
  private height = 1;
  private dpr = 1;
  private layerScale = 1;
  private from = colors.DUSK;
  private target: Light = 'DUSK';
  private start = -3;
  private nightStart = 0;
  private throughDusk = false;
  private frame = 0;
  private time = 0;
  private lastFrame?: number;
  private fireAnchor: HTMLElement | null = null;
  private fireX = 0;
  private fireY = 0;
  private pointer = 0;
  private layers: Layer[][] = [];
  private houses: House[] = [];
  private readonly haze: Canvas;
  private howl = false;
  private howlLevel = 0;
  private dead = false;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    const { image, ctx } = surface(256, 64);
    ctx.scale(4, 1);
    const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, '#c1d2e4c0');
    gradient.addColorStop(.55, '#a6c2d367');
    gradient.addColorStop(1, '#a6c2d300');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
    this.haze = image;
    const redraw = () => this.resize();
    new ResizeObserver(redraw).observe(canvas);
    window.addEventListener('resize', redraw);
    window.addEventListener('scroll', () => {
      this.findFire();
      this.requestFrame();
    }, { capture: true, passive: true });
    window.addEventListener('pointermove', ({ clientX }) => {
      if (!this.motion.matches) this.pointer = clamp(clientX / this.width) - .5;
    }, { passive: true });
    this.motion.addEventListener('change', () => this.requestFrame());
    document.addEventListener('visibilitychange', () => {
      cancelAnimationFrame(this.frame);
      this.frame = 0;
      this.lastFrame = undefined;
      this.requestFrame();
    });
    this.resize();
  }

  set(mode: SceneMode, anchor: HTMLElement | null, howl: boolean): void {
    this.dead = mode === 'DEAD';
    if (mode !== 'DEAD' && this.target !== mode) {
      this.from = this.blend();
      this.throughDusk = this.target !== 'DUSK' && mode !== 'DUSK';
      this.target = mode;
      this.start = this.time;
      if (mode === 'NIGHT') this.nightStart = this.time;
    }
    this.howl = howl && !this.dead;
    this.fireAnchor = anchor;
    this.findFire();
    this.requestFrame();
  }

  private resize(): void {
    if (document.hidden) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const { clientWidth: width, clientHeight: height } = this.canvas;
    if (!width || !height) return;
    if (this.layers.length && width === this.width && height === this.height && dpr === this.dpr) return;
    this.width = width;
    this.height = height;
    this.dpr = dpr;
    // Bound the pixel cost of the 15 cached surfaces at large Retina sizes.
    const scaleCache = this.layerScale = Math.min(dpr, Math.sqrt(2_000_000 / (width * height)));
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const positions = width < 550 ? [.075, .28, .51, .76, .94] : [.045, .18, .32, .47, .58, .73, .88, .98];
    const scale = Math.min(1.23, Math.max(.57, width / 910));
    this.houses = positions.map((position, i) => ({
      x: position * width, y: (ridges[2]!(position) + .071 + random(i + 7) * .026) * height,
      scale: scale * (.88 + .26 * random(i + 64)), color: i % 4, flip: i % 2 === 0 ? 1 : -1,
    }));
    this.layers = lights.map((light) => {
      const skyLayer = surface(Math.ceil(width * scaleCache), Math.ceil(height * scaleCache));
      skyLayer.ctx.scale(scaleCache, scaleCache);
      sky(skyLayer.ctx, width, height, light);
      return [{ image: skyLayer.image, top: 0 }, ...[.21, .32, .42, .63].map((portion, layer) => {
        const top = Math.max(0, Math.floor(height * portion) - 70);
        const { image, ctx } = surface(Math.ceil((width + 48) * scaleCache), Math.ceil((height - top) * scaleCache));
        ctx.setTransform(scaleCache, 0, 0, scaleCache, 24 * scaleCache, -top * scaleCache);
        landscape(ctx, width, height, light, layer);
        if (layer === 2) village(ctx, width, height, light, this.houses);
        return { image, top };
      })];
    });
    this.findFire();
    this.requestFrame();
  }

  private requestFrame(): void {
    if (!this.frame && !document.hidden) {
      if (!this.layers.length || this.width !== this.canvas.clientWidth || this.height !== this.canvas.clientHeight
        || this.dpr !== Math.min(2, window.devicePixelRatio || 1)) {
        this.resize();
        if (this.frame || !this.layers.length) return;
      }
      this.frame = requestAnimationFrame(this.tick);
    }
  }

  private tick = (now: number): void => {
    this.frame = 0;
    const elapsed = this.lastFrame === undefined ? 0 : Math.min(.05, (now - this.lastFrame) / 1000);
    this.time += elapsed;
    this.lastFrame = now;
    this.howlLevel = this.motion.matches ? Number(this.howl) : lerp(this.howlLevel, Number(this.howl), ease(elapsed * 12));
    this.paint();
    if (!this.motion.matches || this.time - this.start < 3) this.frame = requestAnimationFrame(this.tick);
    else this.lastFrame = undefined;
  };

  private blend(): Blend {
    const progress = clamp((this.time - this.start) / 3);
    const twilight = this.throughDusk && progress < .5;
    const begin = this.throughDusk && !twilight ? colors.DUSK : this.from;
    const end = twilight ? colors.DUSK : colors[this.target];
    const weight = ease(this.throughDusk ? (twilight ? progress * 2 : progress * 2 - 1) : progress);
    return [lerp(begin[0], end[0], weight), lerp(begin[1], end[1], weight), lerp(begin[2], end[2], weight)];
  }

  private paint(): void {
    const { ctx, width: w, height: h } = this;
    const blend = this.blend();
    const [day, dusk, night] = blend;
    const t = this.motion.matches ? 0 : this.time;
    const phaseAge = t === 0 ? 0 : Math.max(0, t - this.start);
    const shift = (this.motion.matches ? 0 : this.pointer) * 22;
    this.drawLayer(0, 0, blend);
    this.heavens(t, phaseAge, day, dusk, night);
    this.drawLayer(1, shift * .28, blend);
    this.fog(h * .49, night * .32 + dusk * .10, t, .8);
    this.drawLayer(2, shift * .52, blend);
    if (night > .01) this.wolves(shift * .52, night, t);
    this.fog(h * .62, night * .38 + dusk * .12, t, -.5);
    this.drawLayer(3, shift * .79, blend);
    this.cottages(shift * .79, t, day, dusk, night);
    this.fog(h * .79, night * .48 + dusk * .10, t, 1.1);
    this.drawLayer(4, shift, blend);
    ctx.globalAlpha = night;
    if (night > .01) for (const [a, b, c] of fireflies) {
      const shimmer = .34 + .32 * Math.sin(2 * t + c * 30);
      ctx.fillStyle = 'rgba(255,224,132,' + shimmer + ')';
      disc(ctx, w * a + 15 * Math.sin(t + b * 15), h * (.70 + .25 * b) + 9 * Math.cos(t * .7 + a * 9), .7 + c * 1.3);
    }
    ctx.globalAlpha = 1;
    if (this.fireY > -70 && this.fireY < h + 70) {
      fire(ctx, this.fireX, this.fireY, t, Math.max(night, dusk * .65), this.fireAnchor ? 1 : .84);
    }
  }

  private drawLayer(index: number, offset: number, weights: Blend): void {
    let drawn = 0;
    for (const [i, weight] of weights.entries()) {
      if (weight < .001) continue;
      const { image, top } = this.layers[i]![index]!;
      drawn += weight;
      this.ctx.globalAlpha = weight / drawn;
      this.ctx.drawImage(image, index === 0 ? 0 : offset - 24, top,
        image.width / this.layerScale, image.height / this.layerScale);
    }
    this.ctx.globalAlpha = 1;
  }

  private heavens(t: number, phaseAge: number, day: number, dusk: number, night: number): void {
    const { ctx, width: w, height: h } = this;
    if (night > .01) {
      ctx.fillStyle = '#fff2ce';
      for (const [a, b, c] of particles) {
        ctx.globalAlpha = night * (.36 + .28 * Math.sin(t * (1.1 + b) + c * 28) + .18 * c);
        disc(ctx, w * a, h * (.025 + b * .49), .6 + c ** 3 * 1.2);
      }
      this.orb(w * .76, h * .235, night, true);
    }
    if (day + dusk > .01) {
      const noon = .28 + .53 * clamp(phaseAge / 140);
      const sunX = w * lerp(.35 + noon * .44, .76, dusk);
      const sunY = h * lerp(.50 - .30 * Math.sin(Math.PI * noon), .45, dusk);
      this.orb(sunX, sunY, day + dusk * .84, false);
      if (day > .01) {
        const rays = ctx.createLinearGradient(sunX, sunY, w * .25, h * .70);
        rays.addColorStop(0, '#fff6ce91');
        rays.addColorStop(1, '#fff6ce00');
        ctx.fillStyle = rays;
        ctx.globalAlpha = day * .31;
        for (const dx of [0, .14, .34]) {
          ctx.beginPath();
          ctx.moveTo(sunX, sunY);
          ctx.lineTo(w * (.08 + dx), h * .75);
          ctx.lineTo(w * (.15 + dx), h * .75);
          ctx.fill();
        }
        this.birds(t, day);
      }
      ctx.fillStyle = '#fff2df';
      for (let i = 0; i < 6; i++) {
        const x = (fraction(.178 * i + t * (.003 + i * .00027) + .06) * 1.45 - .22) * w;
        const y = h * (.12 + random(i + 40) * .26);
        const s = (40 + random(i) * 62) * Math.min(1.5, Math.max(.7, w / 800));
        ctx.globalAlpha = (day * .51 + dusk * .13) * Math.min(1, (x + s * 2) / s, (w + s * 2 - x) / s);
        ctx.beginPath();
        ctx.moveTo(x - s, y + 7);
        ctx.bezierCurveTo(x - s * .4, y - 4, x - s * .54, y - 12, x - s * .2, y - 11);
        ctx.bezierCurveTo(x + s * .16, y - 39, x + s * .48, y - 22, x + s * .58, y - 10);
        ctx.quadraticCurveTo(x + s * .84, y - 8, x + s * 1.44, y + 5);
        ctx.quadraticCurveTo(x, y + 14, x - s, y + 7);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  private orb(x: number, y: number, alpha: number, moon: boolean): void {
    const ctx = this.ctx;
    const r = Math.max(20, Math.min(37, this.width * .033));
    ctx.globalAlpha = alpha;
    const glow = ctx.createRadialGradient(x, y, r * .5, x, y, r * 3.3);
    glow.addColorStop(0, moon ? '#dbe8ef5c' : '#ffebaa9c');
    glow.addColorStop(1, '#fde5b800');
    ctx.fillStyle = glow;
    disc(ctx, x, y, r * 3.3);
    ctx.fillStyle = moon ? '#e7e5da' : '#ffe7a4';
    if (!moon) disc(ctx, x, y, r);
    else {
      ctx.beginPath();
      ctx.arc(x, y, r, -.96, 1.17, true);
      ctx.quadraticCurveTo(x - r * .80, y + r * .18, x + r * .57, y - r * .82);
      ctx.fill();
    }
  }

  private birds(t: number, day: number): void {
    const { ctx, width: w, height: h } = this;
    ctx.globalAlpha = day * .82;
    ctx.strokeStyle = '#384f59';
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    for (const [i, a] of [.56, .02].entries()) {
      const x = (fraction(a + t * .013) * 1.36 - .18) * w;
      const y = h * (.28 + i * .10) + Math.sin(t * .42) * 12;
      for (let j = 0; j < 5; j++) {
        const dx = x - j * 11;
        const dy = y + (j % 2 ? -1 : 1) * j * 3;
        const wing = 3 + 2.6 * Math.sin(t * 7 + j);
        ctx.moveTo(dx - 5, dy - wing);
        ctx.quadraticCurveTo(dx - 2.7, dy - wing, dx, dy);
        ctx.quadraticCurveTo(dx + 2, dy - wing, dx + 5, dy - wing * .7);
      }
    }
    ctx.stroke();
  }

  private fog(y: number, opacity: number, t: number, drift: number): void {
    if (opacity < .01) return;
    const { ctx, width: w, height: h } = this;
    ctx.globalAlpha = opacity;
    for (let i = 0; i < 3; i++) {
      const x = w * ((i - 1) * .48 + .13 * Math.sin(t * .10 * drift + i * 3));
      ctx.drawImage(this.haze, x, y - h * .057 + i % 2 * h * .024, w * 1.08, h * .115);
    }
    ctx.globalAlpha = 1;
  }

  private cottages(offset: number, t: number, day: number, dusk: number, night: number): void {
    const { ctx } = this;
    const total = this.houses.length * 2;
    const nightAge = this.motion.matches ? 0 : this.time - this.nightStart;
    const dawn = this.throughDusk && this.target === 'DAY';
    for (const [i, { x, y, flip, scale }] of this.houses.entries()) {
      if (day > .01) for (let k = 0; k < 5; k++) {
        const progress = fraction(t * .17 + k / 5 + i * .137);
        ctx.globalAlpha = day * .35 * Math.sin(progress * Math.PI);
        ctx.fillStyle = '#ebded4';
        disc(ctx, x + offset + progress ** 1.35 * 26, y - 66 * scale - progress * 34, scale * (2 + progress * 9));
      }
      if (day > .99) continue;
      const lantern = Math.max(dusk, night) * .9;
      if (lantern > .01) {
        const lx = x + offset + 34 * scale * flip;
        const ly = y - 33 * scale;
        const glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, 16 * scale);
        glow.addColorStop(0, '#ffb86acc');
        glow.addColorStop(1, '#ff8a4a00');
        ctx.globalAlpha = lantern * (.85 + .15 * Math.sin(t * 3 + i));
        ctx.fillStyle = glow;
        disc(ctx, lx, ly, 16 * scale);
        ctx.fillStyle = '#ffd08a';
        disc(ctx, lx, ly, 2.2 * scale);
      }
      for (const [j, windowX] of [-20, 9].entries()) {
        const rank = ((total - 1) * (i * 2 + j) + 3) % total;
        const remaining = 1 - ease((nightAge - 4 - rank * 1.32) / .46);
        const twilightLight = dawn ? dusk * remaining * .55 : dusk * ease((dusk - rank / total * .57) * 3.6);
        const alpha = twilightLight + night * remaining;
        if (alpha < .01) continue;
        const wx = x + offset + windowX * scale * flip;
        const wy = y - 28 * scale;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#f9b267';
        ctx.fillRect(wx, wy, 10 * scale * flip, 8 * scale);
        ctx.fillStyle = '#ffe5a4';
        ctx.fillRect(wx + 4.5 * scale * flip, wy, scale * flip, 8 * scale);
      }
    }
    ctx.globalAlpha = 1;
  }

  private wolves(offset: number, night: number, t: number): void {
    const { ctx, width: w, height: h } = this;
    const size = Math.min(.88, Math.max(.45, w / 1040));
    for (const [i, position] of [.73, .84].entries()) {
      const x = w * position + offset;
      const y = h * ridges[1]!(position) + 1;
      const raise = this.howlLevel * (t === 0 ? .75 : .62 + .25 * Math.sin(t * 1.6 - i * 1.9));
      if (raise > .04) {
        ctx.globalAlpha = night * raise * .38;
        ctx.drawImage(this.haze, x - 42 * size, y - 68 * size, 100 * size, 71 * size);
        ctx.globalAlpha = 1;
      }
      wolf(ctx, x, y, size * (i === 0 ? 1 : .82), raise, night);
    }
  }

  private findFire(): void {
    if (this.fireAnchor?.isConnected) {
      const { left, top, width, height } = this.fireAnchor.getBoundingClientRect();
      this.fireX = left + width / 2;
      this.fireY = top + height / 2;
    } else {
      this.fireX = this.width * (this.width > 760 ? .60 : .52);
      this.fireY = this.height * .88;
    }
  }
}

function fire(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, n: number, scale: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  const halo = ctx.createRadialGradient(0, 2, 4, 0, 2, 111 + Math.sin(t * 4) * 4);
  halo.addColorStop(0, 'rgba(244,162,97,' + (.27 + n * .29) + ')');
  halo.addColorStop(.42, 'rgba(244,162,97,.13)');
  halo.addColorStop(1, 'transparent');
  ctx.fillStyle = halo;
  disc(ctx, 0, 2, 116);
  ctx.fillStyle = '#3a2523';
  ctx.beginPath();
  ctx.ellipse(0, 18, 44, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 10; i++) {
    const angle = i / 10 * Math.PI * 2;
    ctx.fillStyle = i % 2 === 0 ? '#7e6655' : '#594b47';
    disc(ctx, Math.cos(angle) * 32, 16 + Math.sin(angle) * 8, 4 + random(i) * 3);
  }
  ctx.strokeStyle = '#a55e39';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-21, 9); ctx.lineTo(20, 19); ctx.moveTo(18, 8); ctx.lineTo(-17, 19);
  ctx.stroke();
  for (const [i, color] of ['#f18b52', '#f4a261', '#ffe6a3'].entries()) {
    const lean = Math.sin(t * (3 + i) + i) * 6;
    const width = 22 - i * 6;
    const top = -19 - 30 * n + 6 * i + Math.cos(t * (4 + i)) * 4;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-width, 12);
    ctx.quadraticCurveTo(-width * 1.45, -6, lean + i * 2, top);
    ctx.bezierCurveTo(lean + width * .32, -18, width * 1.35, -20, width, 12);
    ctx.quadraticCurveTo(0, 22 - i, -width, 12);
    ctx.fill();
  }
  for (const [a, b, c] of sparks) {
    const life = fraction(t * (.45 + c / 2) + b);
    ctx.fillStyle = 'rgba(255,206,124,' + ((1 - life) * (.35 + c * .6)) + ')';
    disc(ctx, (a - .5) * (20 + life * 92) + Math.sin(t * 3 + a * 9) * 3, -life * (28 + n * 88 + b * 28), 1 + c);
  }
  ctx.restore();
}
