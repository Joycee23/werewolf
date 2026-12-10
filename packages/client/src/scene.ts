type RGB = readonly [number, number, number];
const mix = (day: RGB, night: RGB, n: number): string =>
  'rgb(' + day.map((value, i) => Math.round(value + (night[i]! - value) * n)).join(',') + ')';
const fraction = (n: number) => n - Math.floor(n);
const random = (n: number) => fraction(Math.sin(n * 41.93 + 4.27) * 7351.421);
const motes = Array.from({ length: 78 }, (_, i) => [random(i * 3), random(i * 3 + 1), random(i * 3 + 2)] as const);
const fireflies = motes.slice(0, 26);
const sparks = motes.slice(0, 29);
const wooded = [
  { y: .59, amplitude: .046, day: [93, 126, 122], night: [44, 65, 91], trees: 34, seed: 3 },
  { y: .68, amplitude: .053, day: [63, 101, 94], night: [33, 55, 72], trees: 32, seed: 17 },
  { y: .77, amplitude: .044, day: [41, 76, 72], night: [24, 44, 56], trees: 24, seed: 29 },
  { y: .90, amplitude: .045, day: [24, 54, 52], night: [14, 29, 39], trees: 14, seed: 39 },
] as const;
type Layer = (typeof wooded)[number] & { land: Path2D; ridge: (x: number) => number };

export class VillageScene {
  private ctx: CanvasRenderingContext2D | null;
  private media = matchMedia('(prefers-reduced-motion: reduce)');
  private width = 1;
  private height = 1;
  private night = 1;
  private from = 1;
  private to = 1;
  private transition = 0;
  private frame = 0;
  private fire: HTMLElement | null = null;
  private fireX = 0;
  private fireY = 0;
  private xShift = 0;
  private layers: Layer[] = [];

  constructor(canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d', { alpha: false });
    const redraw = () => {
      this.width = canvas.clientWidth;
      this.height = canvas.clientHeight;
      const scale = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(this.width * scale);
      canvas.height = Math.round(this.height * scale);
      this.ctx?.setTransform(scale, 0, 0, scale, 0, 0);
      this.buildLandscape();
      this.findFire();
      this.paint(performance.now());
    };
    new ResizeObserver(redraw).observe(canvas);
    window.addEventListener('resize', redraw);
    window.addEventListener('scroll', () => {
      this.findFire();
      if (this.media.matches) this.paint(0);
    }, { passive: true, capture: true });
    window.addEventListener('pointermove', ({ clientX }) => {
      this.xShift = clientX / this.width - .5;
    }, { passive: true });
    const restart = () => {
      cancelAnimationFrame(this.frame);
      if (document.hidden) return;
      if (this.media.matches) this.paint(0);
      else this.frame = requestAnimationFrame(this.tick);
    };
    this.media.addEventListener('change', restart);
    document.addEventListener('visibilitychange', restart);
    redraw();
    restart();
  }

  set(night: boolean, fire: HTMLElement | null): void {
    const end = Number(night);
    if (end !== this.to) {
      this.from = this.night;
      this.to = end;
      this.transition = performance.now();
    }
    this.fire = fire;
    this.findFire();
    if (this.media.matches) this.paint(0);
  }

  private findFire(): void {
    if (!this.fire?.isConnected) {
      this.fireX = this.width * (this.width > 760 ? .49 : .52);
      this.fireY = this.height * .84;
      return;
    }
    const { left, top, width, height } = this.fire.getBoundingClientRect();
    this.fireX = left + width / 2;
    this.fireY = top + height / 2;
  }

  private tick = (ms: number): void => {
    this.paint(ms);
    this.frame = requestAnimationFrame(this.tick);
  };

  private buildLandscape(): void {
    const { width, height } = this;
    this.layers = wooded.map((layer) => {
      const { y, amplitude, trees, seed } = layer;
      const ridge = (x: number) => height * (y + amplitude * (Math.sin(x * 7 + seed) * .62 + Math.cos(x * 17 + seed) * .38));
      const land = new Path2D();
      land.moveTo(-30, height);
      for (let i = -2; i <= 82; i++) {
        const x = i / 80;
        land.lineTo(x * width, ridge(x));
      }
      land.lineTo(width + 30, height);
      land.closePath();
      for (let i = 0; i < trees; i++) {
        const x = (i + random(seed + i) * .9) / trees;
        const size = (12 + random(i * 3 + seed) * 45) * (y - .28) * Math.min(1.5, height / 600 + .3);
        pine(land, x * width, ridge(x) + 4, size);
      }
      return { ...layer, land, ridge };
    });
  }

  private paint(ms: number): void {
    const ctx = this.ctx;
    if (!ctx || document.hidden) return;
    const { width: w, height: h } = this;
    const u = this.media.matches ? 1 : Math.min(1, Math.max(0, (ms - this.transition) / 2000));
    this.night = this.from + (this.to - this.from) * (u * u * (3 - 2 * u));
    const n = this.night;
    const t = this.media.matches ? 0 : ms / 1000;
    const sky = ctx.createLinearGradient(0, 0, 0, h * .78);
    sky.addColorStop(0, mix([61, 109, 137], [14, 26, 43], n));
    sky.addColorStop(.68, mix([133, 162, 147], [29, 53, 87], n));
    sky.addColorStop(1, mix([233, 181, 112], [88, 102, 113], n));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    for (const [x, y, sparkle] of motes) {
      ctx.fillStyle = 'rgba(250,225,166,' + (n * (.23 + .33 * sparkle + .16 * Math.sin(t * 2 + x * 30))) + ')';
      ctx.fillRect(x * w, (y * .46 + .02) * h, 1 + sparkle, 1 + sparkle);
    }
    this.orb(ctx, n, true);
    this.orb(ctx, 1 - n, false);

    for (const layer of this.layers) {
      const { y, night, day, seed, land, ridge } = layer;
      const shift = this.media.matches ? 0 : this.xShift * seed * .52;
      ctx.save();
      ctx.translate(shift, 0);
      ctx.fillStyle = mix(day, night, n);
      ctx.fill(land);
      if (seed === 29) this.houses(ctx, ridge, n);
      ctx.restore();
      if (seed !== 39) {
        const fy = (y + .025 + Math.sin(t * .19 + seed) * .013) * h;
        const fog = ctx.createLinearGradient(0, fy - 32, 0, fy + 26);
        fog.addColorStop(0, 'transparent');
        fog.addColorStop(.5, 'rgba(191,204,192,' + (.13 - n * .045) + ')');
        fog.addColorStop(1, 'transparent');
        ctx.fillStyle = fog;
        ctx.fillRect(0, fy - 32, w, 58);
      }
    }
    for (const [x, y, shimmer] of fireflies) {
      const fx = x * w + Math.sin(t * .56 + y * 21) * 18;
      const fy = (.68 + y * .30) * h + Math.cos(t * .65 + x * 20) * 15;
      ctx.fillStyle = 'rgba(245,200,112,' + (n * (.3 + .3 * Math.sin(t * 1.9 + shimmer * 18))) + ')';
      circle(ctx, fx, fy, 1.2 + shimmer);
    }
    if (this.fireY > -70 && this.fireY < h + 70) fire(ctx, this.fireX, this.fireY, t, n, this.fire !== null ? 1 : .83);
  }

  private orb(ctx: CanvasRenderingContext2D, amount: number, moon: boolean): void {
    if (!amount) return;
    const endpoint = moon ? (this.fire ? .76 : .58) : .82;
    const x = this.width * (moon ? .12 + (endpoint - .12) * amount : 1.08 - (1.08 - endpoint) * amount);
    const y = this.height * (.75 - .58 * Math.sin(amount * Math.PI * .63));
    const r = Math.min(37, Math.max(21, this.width * .035));
    ctx.save();
    ctx.globalAlpha = amount;
    const glow = ctx.createRadialGradient(x, y, r * .7, x, y, r * 3.3);
    glow.addColorStop(0, moon ? 'rgba(236,215,157,.2)' : 'rgba(255,211,113,.45)');
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    circle(ctx, x, y, r * 3.3);
    ctx.fillStyle = moon ? '#f5db9c' : '#f9d47f';
    ctx.beginPath();
    ctx.arc(x, y, r, -1.05, 1.55, true);
    if (moon) ctx.quadraticCurveTo(x - r * .92, y + r * .33, x + r * .5, y - r * .867);
    else ctx.arc(x, y, r, 1.55, -1.05, true);
    ctx.fill();
    ctx.restore();
  }

  private houses(ctx: CanvasRenderingContext2D, ridge: (x: number) => number, n: number): void {
    const positions = [.03, .109, .25, .56, .66, .84, .93, .978];
    for (const [i, p] of positions.entries()) {
      const x = p * this.width;
      const y = ridge(p) + 19;
      const s = 13 + random(i + 64) * Math.min(25, this.width / 45);
      ctx.fillStyle = mix([84, 92, 77], [31, 44, 51], n);
      ctx.fillRect(x - s * .6, y - s * .8, s * 1.2, s * .81);
      ctx.fillStyle = mix([48, 61, 57], [16, 31, 42], n);
      ctx.beginPath();
      ctx.moveTo(x - s * .8, y - s * .75);
      ctx.lineTo(x - s * .08, y - s * 1.47);
      ctx.quadraticCurveTo(x + s * .30, y - s * .96, x + s * .83, y - s * .75);
      ctx.fill();
      ctx.fillStyle = mix([55, 61, 57], [238, 167, 95], n);
      ctx.fillRect(x - s * .32, y - s * .56, s * .18, s * .19);
      ctx.fillRect(x + s * .17, y - s * .56, s * .18, s * .19);
    }
  }
}

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function pine(ctx: Path2D, x: number, y: number, s: number): void {
  ctx.moveTo(x - s * .085, y + 1);
  ctx.lineTo(x - s * .08, y - s * .17);
  ctx.lineTo(x - s * .37, y - s * .16);
  ctx.quadraticCurveTo(x - s * .16, y - s * .35, x - s * .12, y - s * .46);
  ctx.lineTo(x - s * .26, y - s * .43);
  ctx.quadraticCurveTo(x - s * .08, y - s * .67, x, y - s);
  ctx.quadraticCurveTo(x + s * .09, y - s * .66, x + s * .24, y - s * .43);
  ctx.lineTo(x + s * .115, y - s * .47);
  ctx.quadraticCurveTo(x + s * .23, y - s * .25, x + s * .38, y - s * .14);
  ctx.lineTo(x + s * .077, y - s * .17);
  ctx.lineTo(x + s * .085, y + 1);
  ctx.closePath();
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
  circle(ctx, 0, 2, 116);
  ctx.fillStyle = '#3a2523';
  ctx.beginPath();
  ctx.ellipse(0, 18, 44, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 10; i++) {
    const angle = i / 10 * Math.PI * 2;
    ctx.fillStyle = i % 2 === 0 ? '#7e6655' : '#594b47';
    circle(ctx, Math.cos(angle) * 32, 16 + Math.sin(angle) * 8, 4 + random(i) * 3);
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
    const top = -51 + 10 * i + Math.cos(t * (4 + i)) * 5;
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
    circle(ctx, (a - .5) * (20 + life * 92) + Math.sin(t * 3 + a * 9) * 3, -life * (45 + b * 105), 1 + c);
  }
  ctx.restore();
}
