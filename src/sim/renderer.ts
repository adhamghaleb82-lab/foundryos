/**
 * Draws the shop. World units are cells: x runs down to the right, y down to the
 * left, z is height in drawing units. One cell is 64 x 32 units on screen.
 */
import { FIXTURES, entryColumn, footprintSize, roomSpec, type Cell } from '../engine/storefront';
import { finishColor } from '../engine/starter';
import { osThemeColor } from '../engine/os';
import { PERSONAS } from '../engine/npc';
import type { DeviceCategory, Fixture, FloorStyle, GameState, Room, WallStyle } from '../engine/types';
import type { Agent, StoreSimulation } from './StoreSimulation';

const HW = 32;
const HH = 16;
const WALL = 92;
const MARGIN = 14;

const FLOORS: Record<FloorStyle, { a: string; b: string; line: string; side: string }> = {
  concrete: { a: '#c9cdce', b: '#c2c7c9', line: 'rgb(0 0 0 / 0.07)', side: '#8f979b' },
  oak: { a: '#d3b48b', b: '#c9a87d', line: 'rgb(80 50 20 / 0.16)', side: '#8d6d47' },
  terrazzo: { a: '#e6e3dc', b: '#e2ded6', line: 'rgb(0 0 0 / 0.05)', side: '#a5a097' },
};
const WALLS: Record<WallStyle, { right: string; left: string; trim: string; cap: string }> = {
  chalk: { right: '#eceae4', left: '#dcd9d1', trim: '#c4c0b6', cap: '#f8f7f3' },
  sage: { right: '#b7c6b6', left: '#a4b5a3', trim: '#849683', cap: '#cbd7ca' },
  graphite: { right: '#4b555b', left: '#3e474d', trim: '#2b3237', cap: '#606b72' },
};

const HEIGHTS: Partial<Record<Fixture['kind'], number>> = { table: 22, pedestal: 30, kiosk: 30, checkout: 26, bench: 14, stool: 14, lamp: 70, fern: 34, palm: 66, sign: 30 };

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DrawOptions {
  arranging: boolean;
  selectedId: string | null;
  /** Fixture being placed or dragged, drawn as a ghost. */
  ghost: { fixture: Fixture; ok: boolean } | null;
  formatPrice: (usd: number) => string;
  /** Tag-sized price for small screens. */
  formatPriceShort: (usd: number) => string;
  accent: string;
}

type Ctx = CanvasRenderingContext2D;
interface Point {
  x: number;
  y: number;
}

const iso = (x: number, y: number, z = 0): Point => ({ x: (x - y) * HW, y: (x + y) * HH - z });

const shade = (hex: string, amount: number): string => {
  const n = Number.parseInt(hex.slice(1), 16);
  const mix = (c: number): number => Math.round(amount < 0 ? c * (1 + amount) : c + (255 - c) * amount);
  return `rgb(${mix((n >> 16) & 255)} ${mix((n >> 8) & 255)} ${mix(n & 255)})`;
};

const poly = (ctx: Ctx, points: Point[], fill: string, stroke?: string): void => {
  ctx.beginPath();
  points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
};

/** Isometric cuboid. x, y, w, d in cells. z and h in units. */
const box = (ctx: Ctx, x: number, y: number, z: number, w: number, d: number, h: number, color: string): void => {
  const t = z + h;
  poly(ctx, [iso(x, y + d, t), iso(x + w, y + d, t), iso(x + w, y + d, z), iso(x, y + d, z)], shade(color, -0.16));
  poly(ctx, [iso(x + w, y, t), iso(x + w, y + d, t), iso(x + w, y + d, z), iso(x + w, y, z)], shade(color, -0.3));
  poly(ctx, [iso(x, y, t), iso(x + w, y, t), iso(x + w, y + d, t), iso(x, y + d, t)], color);
};

const ellipse = (ctx: Ctx, at: Point, rx: number, ry: number, fill: string): void => {
  ctx.beginPath();
  ctx.ellipse(at.x, at.y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
};

const roundRect = (ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void => {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
};

export class StoreRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: Ctx;
  private readonly backdrop = document.createElement('canvas');
  private backdropKey = '';
  private cssWidth = 0;
  private cssHeight = 0;
  private dpr = 1;
  private scale = 1;
  private originX = 0;
  private originY = 0;
  private rows = 7;
  zoom = 1;
  panX = 0;
  panY = 0;

  constructor(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('This browser cannot draw the storefront.');
    this.canvas = canvas;
    this.ctx = ctx;
  }

  /** Height that shows the whole room at the given width. */
  static idealHeight(width: number, room: Pick<Room, 'tier'>): number {
    const { cols, rows } = roomSpec(room);
    const w = (cols + rows) * HW + MARGIN * 2;
    const h = (cols + rows) * HH + WALL + 40 + MARGIN * 2;
    return (width / w) * h;
  }

  resize(width: number, height: number): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.cssWidth = width;
    this.cssHeight = height;
    const w = Math.max(1, Math.round(width * this.dpr));
    const h = Math.max(1, Math.round(height * this.dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.backdropKey = '';
    }
  }

  private fit(room: Pick<Room, 'tier'>): void {
    const { cols, rows } = roomSpec(room);
    const worldW = (cols + rows) * HW + MARGIN * 2;
    const worldH = (cols + rows) * HH + WALL + 40 + MARGIN * 2;
    const fit = Math.min(this.cssWidth / worldW, this.cssHeight / worldH);
    this.scale = fit * this.zoom;
    const spareX = Math.max(0, (worldW * this.scale - this.cssWidth) / 2 + 20);
    const spareY = Math.max(0, (worldH * this.scale - this.cssHeight) / 2 + 20);
    this.panX = this.zoom <= 1 ? 0 : Math.min(spareX, Math.max(-spareX, this.panX));
    this.panY = this.zoom <= 1 ? 0 : Math.min(spareY, Math.max(-spareY, this.panY));
    const midX = ((cols - rows) * HW) / 2;
    const midY = ((cols + rows) * HH + 40 - WALL) / 2;
    this.originX = this.cssWidth / 2 - midX * this.scale + this.panX;
    this.originY = this.cssHeight / 2 - midY * this.scale + this.panY;
  }

  private toScreen(p: Point): Point {
    return { x: this.originX + p.x * this.scale, y: this.originY + p.y * this.scale };
  }

  private toWorld(cssX: number, cssY: number, z = 0): Point {
    const sx = (cssX - this.originX) / this.scale;
    const sy = (cssY - this.originY) / this.scale + z;
    return { x: (sx / HW + sy / HH) / 2, y: (sy / HH - sx / HW) / 2 };
  }

  /** Floor cell under the pointer. May lie outside the room. */
  cellAt(cssX: number, cssY: number): Cell {
    const p = this.toWorld(cssX, cssY);
    return { x: Math.floor(p.x), y: Math.floor(p.y) };
  }

  /** Wall segment under the pointer, as the position a wall fixture would take. */
  wallAt(cssX: number, room: Pick<Room, 'tier'>): { x: number; y: number; rot: 0 | 1 } {
    const { cols, rows } = roomSpec(room);
    const sx = (cssX - this.originX) / this.scale;
    return sx >= 0
      ? { x: Math.min(cols - 1, Math.floor(sx / HW)), y: 0, rot: 0 }
      : { x: 0, y: Math.min(rows - 1, Math.floor(-sx / HW)), rot: 1 };
  }

  /** Topmost fixture under the pointer. */
  fixtureAt(cssX: number, cssY: number, fixtures: Fixture[], room: Pick<Room, 'tier'>): Fixture | null {
    const floor = fixtures.filter((f) => FIXTURES[f.kind].mount === 'floor').sort((a, b) => this.depth(b) - this.depth(a));
    for (const f of floor) {
      const { w, d } = footprintSize(f);
      const top = (HEIGHTS[f.kind] ?? 20) + (FIXTURES[f.kind].stands > 0 ? 16 : 0);
      for (let z = 0; z <= top; z += 5) {
        const p = this.toWorld(cssX, cssY, z);
        if (p.x >= f.x && p.x < f.x + w && p.y >= f.y && p.y < f.y + d) return f;
      }
    }
    const spot = this.wallAt(cssX, room);
    const along = spot.rot === 0 ? spot.x + 0.5 : spot.y + 0.5;
    const base = this.toScreen({ x: 0, y: along * HH }).y;
    const height = (base - cssY) / this.scale;
    if (height < 14 || height > WALL) return null;
    return fixtures.find((f) => FIXTURES[f.kind].mount === 'wall' && f.rot === spot.rot && f.x === spot.x && f.y === spot.y) ?? null;
  }

  private depth(f: Fixture): number {
    const { w, d } = footprintSize(f);
    return f.x + w / 2 + f.y + d / 2;
  }

  draw(sim: StoreSimulation, state: GameState, options: DrawOptions): void {
    if (this.cssWidth === 0) return;
    const { ctx } = this;
    this.rows = roomSpec(state.room).rows;
    this.fit(state.room);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.drawBackdrop(state.room, options.arranging);

    const k = this.dpr * this.scale;
    ctx.setTransform(k, 0, 0, k, this.dpr * this.originX, this.dpr * this.originY);

    const hidden = options.ghost?.fixture.id;
    const fixtures = state.fixtures.filter((f) => f.id !== hidden);
    for (const f of fixtures) if (FIXTURES[f.kind].mount === 'wall') this.drawWallFixture(f, options);
    if (options.ghost) this.drawGhostFootprint(options.ghost.fixture, options.ghost.ok);
    const selected = fixtures.find((f) => f.id === options.selectedId);
    if (selected && FIXTURES[selected.kind].mount === 'floor') this.drawFootprint(selected, options.accent, 0.28);

    const items: { depth: number; draw: () => void }[] = [];
    for (const f of fixtures) if (FIXTURES[f.kind].mount === 'floor') items.push({ depth: this.depth(f), draw: () => this.drawFloorFixture(f, state) });
    if (options.ghost) {
      const { fixture, ok } = options.ghost;
      const draw = (): void => {
        ctx.save();
        ctx.globalAlpha = ok ? 0.85 : 0.45;
        if (FIXTURES[fixture.kind].mount === 'floor') this.drawFloorFixture(fixture, state);
        else this.drawWallFixture(fixture, options);
        ctx.restore();
      };
      items.push({ depth: this.depth(fixture) + 0.01, draw });
    }
    if (!options.arranging) for (const a of sim.agents) items.push({ depth: a.x + a.y, draw: () => this.drawAgent(a) });
    items.sort((a, b) => a.depth - b.depth);
    for (const item of items) item.draw();

    // Labels sit in screen space so they stay readable at any zoom.
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const tags: Box[] = [];
    for (const f of fixtures) this.drawTags(f, state, options, tags);
    if (!options.arranging) {
      this.drawBubbles(sim.agents);
      for (const p of sim.popups) this.drawPopup(p.x, p.y, options.formatPrice(p.amount), p.age);
    }
  }

  /* ---------- Room ---------- */

  private drawBackdrop(room: Room, arranging: boolean): void {
    const key = [room.tier, room.floor, room.wall, this.canvas.width, this.canvas.height, this.scale.toFixed(4), this.originX.toFixed(1), this.originY.toFixed(1), arranging].join('|');
    if (key !== this.backdropKey) {
      this.backdropKey = key;
      this.backdrop.width = this.canvas.width;
      this.backdrop.height = this.canvas.height;
      const ctx = this.backdrop.getContext('2d');
      if (ctx) this.paintRoom(ctx, room, arranging);
    }
    this.ctx.drawImage(this.backdrop, 0, 0);
  }

  private paintRoom(ctx: Ctx, room: Room, arranging: boolean): void {
    const { cols, rows } = roomSpec(room);
    const floor = FLOORS[room.floor];
    const wall = WALLS[room.wall];
    const k = this.dpr * this.scale;
    ctx.setTransform(k, 0, 0, k, this.dpr * this.originX, this.dpr * this.originY);

    // Floor slab edges
    poly(ctx, [iso(0, rows), iso(cols, rows), iso(cols, rows, -10), iso(0, rows, -10)], floor.side);
    poly(ctx, [iso(cols, 0), iso(cols, rows), iso(cols, rows, -10), iso(cols, 0, -10)], shade(floor.side, -0.18));

    // Pavement in front of the door
    const door = entryColumn(room);
    poly(ctx, [iso(door - 0.3, rows, -10), iso(door + 1.3, rows, -10), iso(door + 1.3, rows + 2, -10), iso(door - 0.3, rows + 2, -10)], '#a9b1b5');
    poly(ctx, [iso(door, rows, -2), iso(door + 1, rows, -2), iso(door + 1, rows + 0.6, -10), iso(door, rows + 0.6, -10)], '#c3cacd');

    for (let x = 0; x < cols; x++) {
      for (let y = 0; y < rows; y++) {
        const alternate = room.floor === 'oak' ? (y + Math.floor(x / 2)) % 2 === 0 : (x + y) % 2 === 0;
        poly(ctx, [iso(x, y), iso(x + 1, y), iso(x + 1, y + 1), iso(x, y + 1)], alternate ? floor.a : floor.b, floor.line);
      }
    }
    if (room.floor === 'oak') {
      ctx.strokeStyle = floor.line;
      ctx.lineWidth = 0.8;
      for (let y = 0.5; y < rows; y++) {
        const a = iso(0, y);
        const b = iso(cols, y);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
    if (room.floor === 'terrazzo') {
      const colors = ['#b9a48c', '#8fa3a0', '#c58f79', '#9a9a94'];
      for (let i = 0; i < cols * rows * 5; i++) {
        const x = ((i * 0.7548776662) % 1) * cols;
        const y = ((i * 0.5698402909) % 1) * rows;
        ellipse(ctx, iso(x, y), 1.5 + (i % 3) * 0.6, 0.8 + (i % 2) * 0.4, colors[i % 4] ?? '#999999');
      }
    }

    // Doormat
    poly(ctx, [iso(door + 0.12, rows - 0.72), iso(door + 0.88, rows - 0.72), iso(door + 0.88, rows - 0.08), iso(door + 0.12, rows - 0.08)], '#4a5459');

    if (arranging) {
      ctx.strokeStyle = 'rgb(20 40 80 / 0.28)';
      ctx.lineWidth = 0.8;
      for (let x = 0; x <= cols; x++) this.line(ctx, iso(x, 0), iso(x, rows));
      for (let y = 0; y <= rows; y++) this.line(ctx, iso(0, y), iso(cols, y));
      poly(ctx, [iso(door, rows - 2), iso(door + 1, rows - 2), iso(door + 1, rows), iso(door, rows)], 'rgb(200 60 40 / 0.22)');
    }

    // Walls, with a cap so the room reads as a cutaway
    poly(ctx, [iso(0, 0, WALL), iso(cols, 0, WALL), iso(cols, 0), iso(0, 0)], wall.right);
    poly(ctx, [iso(0, 0, WALL), iso(0, rows, WALL), iso(0, rows), iso(0, 0)], wall.left);
    poly(ctx, [iso(0, 0, 7), iso(cols, 0, 7), iso(cols, 0), iso(0, 0)], wall.trim);
    poly(ctx, [iso(0, 0, 7), iso(0, rows, 7), iso(0, rows), iso(0, 0)], shade(wall.trim, -0.1));
    poly(ctx, [iso(0, 0, WALL), iso(cols, 0, WALL), iso(cols, -0.18, WALL), iso(-0.18, -0.18, WALL)], wall.cap);
    poly(ctx, [iso(0, 0, WALL), iso(0, rows, WALL), iso(-0.18, rows, WALL), iso(-0.18, -0.18, WALL)], shade(wall.cap, -0.06));
    poly(ctx, [iso(cols, -0.18, WALL), iso(cols, 0, WALL), iso(cols, 0), iso(cols, -0.18)], shade(wall.right, -0.25));
    poly(ctx, [iso(-0.18, rows, WALL), iso(0, rows, WALL), iso(0, rows), iso(-0.18, rows)], shade(wall.left, -0.2));
  }

  private line(ctx: Ctx, a: Point, b: Point): void {
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  private drawFootprint(f: Fixture, color: string, alpha: number): void {
    const { w, d } = footprintSize(f);
    const { ctx } = this;
    ctx.save();
    ctx.globalAlpha = alpha;
    poly(ctx, [iso(f.x, f.y), iso(f.x + w, f.y), iso(f.x + w, f.y + d), iso(f.x, f.y + d)], color);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  private drawGhostFootprint(f: Fixture, ok: boolean): void {
    if (FIXTURES[f.kind].mount === 'floor') this.drawFootprint(f, ok ? '#1f9d55' : '#d3372c', 0.35);
  }

  /* ---------- Fixtures ---------- */

  private drawFloorFixture(f: Fixture, state: GameState): void {
    const { ctx } = this;
    const { w, d } = footprintSize(f);
    const { x, y } = f;
    const mid = iso(x + w / 2, y + d / 2);
    switch (f.kind) {
      case 'table': {
        this.shadow(x, y, w, d);
        for (const [lx, ly] of [[0.1, 0.1], [w - 0.18, 0.1], [0.1, d - 0.18], [w - 0.18, d - 0.18]] as const) box(ctx, x + lx, y + ly, 0, 0.08, 0.08, 18, '#7c6a55');
        box(ctx, x + 0.06, y + 0.06, 18, w - 0.12, d - 0.12, 4, '#d9bf9a');
        break;
      }
      case 'pedestal':
        this.shadow(x + 0.1, y + 0.1, 0.8, 0.8);
        box(ctx, x + 0.2, y + 0.2, 0, 0.6, 0.6, 27, '#eef1f2');
        box(ctx, x + 0.14, y + 0.14, 27, 0.72, 0.72, 3, '#ffffff');
        break;
      case 'kiosk':
        this.shadow(x + 0.1, y + 0.1, 0.8, 0.8);
        box(ctx, x + 0.16, y + 0.16, 0, 0.68, 0.68, 27, '#39434a');
        box(ctx, x + 0.12, y + 0.12, 27, 0.76, 0.76, 3, '#56636b');
        poly(ctx, [iso(x + 0.16, y + 0.845, 21), iso(x + 0.84, y + 0.845, 21), iso(x + 0.84, y + 0.845, 14), iso(x + 0.16, y + 0.845, 14)], '#3a78ff');
        break;
      case 'checkout': {
        this.shadow(x, y, w, d);
        box(ctx, x + 0.05, y + 0.1, 0, w - 0.1, d - 0.2, 23, '#36424a');
        box(ctx, x, y + 0.04, 23, w, d - 0.08, 3, '#e3e7e9');
        const wide = w > d;
        box(ctx, wide ? x + 0.35 : x + 0.35, wide ? y + 0.35 : y + 0.35, 26, 0.32, 0.22, 13, '#1b2227');
        box(ctx, wide ? x + 1.25 : x + 0.35, wide ? y + 0.32 : y + 1.25, 26, 0.3, 0.3, 3, '#c9593a');
        break;
      }
      case 'bench':
        this.shadow(x, y, w, d);
        box(ctx, x + 0.12, y + 0.2, 0, w - 0.24, d - 0.4, 6, '#5c4a3a');
        box(ctx, x + 0.06, y + 0.14, 6, w - 0.12, d - 0.28, 8, '#7c9686');
        break;
      case 'stool':
        ellipse(ctx, mid, 12, 6, 'rgb(0 0 0 / 0.16)');
        box(ctx, x + 0.45, y + 0.45, 0, 0.1, 0.1, 12, '#5d666b');
        ellipse(ctx, { x: mid.x, y: mid.y - 11 }, 12, 6, '#b5673f');
        ellipse(ctx, { x: mid.x, y: mid.y - 14 }, 12, 6, '#d17d50');
        break;
      case 'lamp': {
        ellipse(ctx, mid, 11, 5.5, '#39434a');
        ctx.strokeStyle = '#39434a';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(mid.x, mid.y);
        ctx.quadraticCurveTo(mid.x - 4, mid.y - 78, mid.x + 13, mid.y - 66);
        ctx.stroke();
        const glow = ctx.createRadialGradient(mid.x + 13, mid.y - 54, 2, mid.x + 13, mid.y - 54, 44);
        glow.addColorStop(0, 'rgb(255 226 150 / 0.6)');
        glow.addColorStop(1, 'rgb(255 226 150 / 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(mid.x - 31, mid.y - 98, 88, 88);
        ctx.beginPath();
        ctx.moveTo(mid.x + 8, mid.y - 67);
        ctx.lineTo(mid.x + 18, mid.y - 67);
        ctx.lineTo(mid.x + 24, mid.y - 56);
        ctx.lineTo(mid.x + 2, mid.y - 56);
        ctx.closePath();
        ctx.fillStyle = '#efe3c2';
        ctx.fill();
        break;
      }
      case 'fern':
        this.pot(mid, 9, 12, '#b9684a');
        this.leaves(mid.x, mid.y - 12, 9, 15, '#4f8a58');
        break;
      case 'palm':
        this.pot(mid, 11, 15, '#e6e3db');
        ctx.strokeStyle = '#7b6247';
        ctx.lineWidth = 3;
        this.line(ctx, { x: mid.x, y: mid.y - 14 }, { x: mid.x + 2, y: mid.y - 44 });
        this.leaves(mid.x + 2, mid.y - 44, 10, 24, '#3f7c50');
        break;
      case 'sign': {
        ellipse(ctx, mid, 14, 6, 'rgb(0 0 0 / 0.16)');
        poly(ctx, [{ x: mid.x - 11, y: mid.y - 2 }, { x: mid.x - 8, y: mid.y - 32 }, { x: mid.x + 11, y: mid.y - 24 }, { x: mid.x + 9, y: mid.y + 7 }], '#2b3338');
        poly(ctx, [{ x: mid.x - 7.5, y: mid.y - 6 }, { x: mid.x - 5.5, y: mid.y - 27 }, { x: mid.x + 8, y: mid.y - 21 }, { x: mid.x + 6.5, y: mid.y + 0.5 }], '#f3efe2');
        ctx.fillStyle = '#c9593a';
        ctx.fillRect(mid.x - 3.5, mid.y - 19, 8, 3);
        ctx.fillStyle = '#59646a';
        ctx.fillRect(mid.x - 3.5, mid.y - 13, 8, 1.6);
        ctx.fillRect(mid.x - 3.5, mid.y - 9.5, 6, 1.6);
        break;
      }
      default:
        break;
    }
    this.standSpots(f).forEach(({ x: sx, y: sy, z }, i) => {
      const device = state.devices.find((v) => v.id === f.deviceIds[i]);
      const at = iso(sx, sy, z);
      if (!device) {
        ctx.setLineDash([3, 2.5]);
        ctx.strokeStyle = 'rgb(20 30 38 / 0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(at.x, at.y, 9, 4.5, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        return;
      }
      const os = state.systems.find((o) => o.id === device.osId);
      ctx.save();
      if (device.stock === 0) ctx.globalAlpha *= 0.45;
      this.drawDevice(at, device.category, finishColor(device.finish), osThemeColor(os?.theme ?? 'cobalt'));
      ctx.restore();
    });
  }

  private standSpots(f: Fixture): { x: number; y: number; z: number }[] {
    const count = FIXTURES[f.kind].stands;
    if (count === 0) return [];
    const { w, d } = footprintSize(f);
    const z = HEIGHTS[f.kind] ?? 22;
    if (count === 1) return [{ x: f.x + w / 2, y: f.y + d / 2, z }];
    return w >= d
      ? [{ x: f.x + 0.5, y: f.y + 0.5, z }, { x: f.x + 1.5, y: f.y + 0.5, z }]
      : [{ x: f.x + 0.5, y: f.y + 0.5, z }, { x: f.x + 0.5, y: f.y + 1.5, z }];
  }

  private shadow(x: number, y: number, w: number, d: number): void {
    poly(this.ctx, [iso(x, y), iso(x + w, y), iso(x + w, y + d), iso(x, y + d)], 'rgb(0 0 0 / 0.1)');
  }

  private pot(at: Point, r: number, h: number, color: string): void {
    const { ctx } = this;
    ellipse(ctx, at, r + 3, (r + 3) / 2, 'rgb(0 0 0 / 0.15)');
    ctx.beginPath();
    ctx.moveTo(at.x - r * 0.75, at.y);
    ctx.lineTo(at.x - r, at.y - h);
    ctx.lineTo(at.x + r, at.y - h);
    ctx.lineTo(at.x + r * 0.75, at.y);
    ctx.ellipse(at.x, at.y, r * 0.75, r * 0.37, 0, 0, Math.PI);
    ctx.fillStyle = color;
    ctx.fill();
    ellipse(ctx, { x: at.x, y: at.y - h }, r, r / 2, shade(color, -0.35));
  }

  private leaves(x: number, y: number, count: number, length: number, color: string): void {
    const { ctx } = this;
    for (let i = 0; i < count; i++) {
      const angle = Math.PI + (i / (count - 1)) * Math.PI;
      const tipX = x + Math.cos(angle) * length;
      const tipY = y + Math.sin(angle) * length * 0.85 + Math.abs(Math.cos(angle)) * length * 0.3;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + Math.cos(angle) * length * 0.4 - 3, y + Math.sin(angle) * length * 0.9 - 3, tipX, tipY);
      ctx.quadraticCurveTo(x + Math.cos(angle) * length * 0.5 + 3, y + Math.sin(angle) * length * 0.4 + 3, x, y);
      ctx.fillStyle = i % 2 === 0 ? color : shade(color, 0.14);
      ctx.fill();
    }
  }

  /** A device standing on its display, facing the shopper. */
  private drawDevice(at: Point, category: DeviceCategory, finish: { color: string; edge: string }, glow: string): void {
    const { ctx } = this;
    const panel = (w: number, h: number, r: number, inset = 1.4, lift = 0): void => {
      const x = at.x - w / 2;
      const y = at.y - h - lift;
      roundRect(ctx, x, y, w, h, r);
      ctx.fillStyle = finish.color;
      ctx.fill();
      ctx.strokeStyle = finish.edge;
      ctx.lineWidth = 0.8;
      ctx.stroke();
      roundRect(ctx, x + inset, y + inset, w - inset * 2, h - inset * 2, Math.max(0.5, r - 1));
      ctx.fillStyle = '#0d1317';
      ctx.fill();
      ctx.fillStyle = glow;
      ctx.fillRect(x + inset, y + h * 0.58, w - inset * 2, h * 0.42 - inset);
    };
    ellipse(ctx, at, 8, 3.5, 'rgb(0 0 0 / 0.2)');
    switch (category) {
      case 'phone':
        panel(9.5, 17, 2.2);
        break;
      case 'tablet':
        panel(18, 22, 2.2, 1.7);
        break;
      case 'watch':
        ctx.fillStyle = finish.edge;
        ctx.fillRect(at.x - 2.8, at.y - 17, 5.6, 17);
        panel(9.5, 9.5, 2.8, 1.5, 4);
        break;
      case 'laptop':
        poly(ctx, [{ x: at.x - 15, y: at.y }, { x: at.x + 15, y: at.y }, { x: at.x + 12, y: at.y - 4 }, { x: at.x - 12, y: at.y - 4 }], finish.color, finish.edge);
        panel(24, 15, 1.5, 1.2, 4);
        break;
      case 'pc': {
        panel(13, 24, 1.5, 1.6);
        ctx.strokeStyle = glow;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(at.x, at.y - 18, 3, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
    }
  }

  /** Wall pieces are drawn in a sheared frame so they lie flat on the wall. */
  private drawWallFixture(f: Fixture, options: DrawOptions): void {
    const { ctx } = this;
    const at = f.rot === 0 ? iso(f.x, 0) : iso(0, f.y + 1);
    ctx.save();
    ctx.transform(1, f.rot === 0 ? 0.5 : -0.5, 0, 1, at.x, at.y);
    // Local frame: 32 units wide, y grows downward, floor at 0.
    switch (f.kind) {
      case 'poster':
        ctx.fillStyle = 'rgb(0 0 0 / 0.14)';
        ctx.fillRect(7, -69, 21, 31);
        ctx.fillStyle = '#f7f4ec';
        ctx.fillRect(5.5, -71, 21, 31);
        ctx.fillStyle = '#c9593a';
        ctx.fillRect(7.5, -69, 17, 17);
        ctx.fillStyle = '#1b2227';
        roundRect(ctx, 13, -66.5, 6, 12, 1.4);
        ctx.fill();
        ctx.fillStyle = '#59646a';
        ctx.fillRect(7.5, -49, 13, 1.8);
        ctx.fillRect(7.5, -45.5, 9, 1.6);
        break;
      case 'neon':
        ctx.shadowColor = '#5b93ff';
        ctx.shadowBlur = 14 * this.dpr;
        ctx.strokeStyle = '#a9c6ff';
        ctx.lineWidth = 2.6;
        roundRect(ctx, 4, -70, 24, 22, 7);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(12, -53);
        ctx.lineTo(12, -65);
        ctx.lineTo(20, -65);
        ctx.moveTo(12, -59);
        ctx.lineTo(18, -59);
        ctx.stroke();
        break;
      case 'clock':
        ctx.beginPath();
        ctx.arc(16, -62, 10, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = '#2b3338';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(16, -68);
        ctx.lineTo(16, -62);
        ctx.lineTo(20, -60);
        ctx.lineWidth = 1.5;
        ctx.stroke();
        break;
      case 'shelf':
        for (const y of [-64, -46]) {
          ctx.fillStyle = '#8a6d4c';
          ctx.fillRect(2, y, 28, 3);
          ctx.fillStyle = 'rgb(0 0 0 / 0.14)';
          ctx.fillRect(2, y + 3, 28, 2.5);
        }
        ['#c9593a', '#3d66bf', '#567d5e'].forEach((c, i) => {
          ctx.fillStyle = c;
          ctx.fillRect(4 + i * 9, -73, 6.5, 9);
          ctx.fillRect(6 + i * 8, -54, 5, 8);
        });
        break;
      case 'tracklight':
        ctx.fillStyle = '#2b3338';
        ctx.fillRect(1, -84, 30, 2.5);
        for (const x of [6, 16, 26]) {
          const beam = ctx.createLinearGradient(0, -78, 0, -30);
          beam.addColorStop(0, 'rgb(255 236 180 / 0.55)');
          beam.addColorStop(1, 'rgb(255 236 180 / 0)');
          ctx.fillStyle = beam;
          ctx.beginPath();
          ctx.moveTo(x - 1.5, -78);
          ctx.lineTo(x + 1.5, -78);
          ctx.lineTo(x + 8, -30);
          ctx.lineTo(x - 8, -30);
          ctx.fill();
          ctx.fillStyle = '#2b3338';
          ctx.fillRect(x - 2, -82, 4, 5);
        }
        break;
      default:
        break;
    }
    if (options.selectedId === f.id || options.ghost?.fixture.id === f.id) {
      ctx.shadowBlur = 0;
      ctx.strokeStyle = options.ghost && !options.ghost.ok ? '#d3372c' : options.accent;
      ctx.lineWidth = 2;
      ctx.strokeRect(1, -86, 30, 58);
    }
    ctx.restore();
  }

  /* ---------- People ---------- */

  private drawAgent(a: Agent): void {
    const { ctx } = this;
    // The pavement outside the door is one step lower.
    const outside = a.y > this.rows + 0.15 ? -8 : 0;
    const at = iso(a.x, a.y, outside);
    const persona = PERSONAS[a.shopper.persona];
    const moving = a.path.length > 0;
    const swing = moving ? Math.sin(a.stride * 1.6) : 0;
    const bob = moving ? Math.abs(Math.cos(a.stride * 1.6)) * 1.3 : 0;
    const skin = ['#f0c9a4', '#d9a273', '#a86f45', '#7a4b2c', '#e8b78d'][a.look % 5] ?? '#d9a273';
    const hair = ['#2b2320', '#5b3a22', '#a8763a', '#1a1a1e', '#8b8f94'][(a.look >> 2) % 5] ?? '#2b2320';
    const trousers = ['#33404a', '#4a3f38', '#27323f'][a.look % 3] ?? '#33404a';
    ctx.save();
    ctx.globalAlpha = a.opacity;
    ctx.translate(at.x, at.y);
    ellipse(ctx, { x: 0, y: 0 }, 8.5, 4, 'rgb(0 0 0 / 0.2)');
    ctx.scale(a.facing, 1);
    ctx.lineCap = 'round';
    ctx.strokeStyle = trousers;
    ctx.lineWidth = 4.2;
    this.line(ctx, { x: -2.2, y: -13 }, { x: -2.2 + swing * 3.2, y: -1.5 });
    this.line(ctx, { x: 2.2, y: -13 }, { x: 2.2 - swing * 3.2, y: -1.5 });
    ctx.translate(0, -bob);
    roundRect(ctx, -6, -28, 12, 17, 5);
    ctx.fillStyle = persona.shirt;
    ctx.fill();
    ctx.strokeStyle = shade(persona.shirt, -0.22);
    ctx.lineWidth = 3;
    this.line(ctx, { x: 3.5, y: -24 }, { x: 5 - swing * 2.5, y: -15 });
    if (a.bought) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(3, -14, 8, 9);
      ctx.fillStyle = '#c9593a';
      ctx.fillRect(3, -11, 8, 2.5);
    }
    ctx.beginPath();
    ctx.arc(0, -33.5, 6, 0, Math.PI * 2);
    ctx.fillStyle = skin;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-0.6, -34.8, 6.2, Math.PI * 0.86, Math.PI * 1.96);
    ctx.fillStyle = hair;
    ctx.fill();
    if (a.look % 3 === 0) {
      ctx.beginPath();
      ctx.arc(-5, -31.5, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#1b2227';
    ctx.fillRect(2.6, -34, 1.5, 1.9);
    ctx.restore();
  }

  /* ---------- Labels ---------- */

  private drawTags(f: Fixture, state: GameState, options: DrawOptions, placed: Box[]): void {
    const { ctx } = this;
    const spots = this.standSpots(f);
    const roomy = this.scale > 1.05;
    spots.forEach((s, i) => {
      const device = state.devices.find((d) => d.id === f.deviceIds[i]);
      if (!device) return;
      const lift = device.category === 'pc' ? 27 : device.category === 'tablet' ? 25 : 21;
      const p = this.toScreen(iso(s.x, s.y, s.z + lift));
      const soldOut = device.stock === 0;
      const price = roomy ? options.formatPrice(device.price) : options.formatPriceShort(device.price);
      const text = soldOut ? 'Sold out' : roomy ? `${price}  ×${device.stock}` : price;
      ctx.font = '650 11px Archivo, system-ui, sans-serif';
      const width = ctx.measureText(text).width + 12;
      let x = p.x - width / 2;
      let y = p.y - 17 - (i === 0 && spots.length > 1 ? 3 : 0);
      // Slide clear of tags already drawn: sideways for a small overlap, otherwise stack above.
      for (const t of placed) {
        if (x >= t.x + t.w + 2 || x + width + 2 <= t.x || y >= t.y + t.h + 1 || y + 17 <= t.y) continue;
        const right = t.x + t.w + 2 - x;
        const left = x + width + 2 - t.x;
        if (Math.min(left, right) <= 14) x += right <= left ? right : -left;
        else y = t.y - 17;
      }
      placed.push({ x, y, w: width, h: 16 });
      roundRect(ctx, x, y, width, 16, 5);
      ctx.fillStyle = soldOut ? '#ad231b' : device.stock <= 3 ? '#fff2d2' : '#ffffff';
      ctx.fill();
      ctx.strokeStyle = 'rgb(18 30 38 / 0.22)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = soldOut ? '#ffffff' : '#11181c';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText(text, x + 6, y + 8.5);
    });
  }

  private drawBubbles(agents: Agent[]): void {
    const { ctx } = this;
    const talking = agents.filter((a) => a.bubble && a.opacity > 0.3).slice(-4);
    const placed: Box[] = [];
    ctx.font = '600 12px Archivo, system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    for (const a of talking) {
      if (!a.bubble) continue;
      const lines = this.wrap(a.bubble.text, 132);
      const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 18;
      const h = lines.length * 15 + 11;
      const head = this.toScreen(iso(a.x, a.y, 42));
      const x = Math.min(this.cssWidth - w - 4, Math.max(4, head.x - w / 2));
      let y = Math.max(4, head.y - h - 7);
      // Nudge up when two people talk side by side.
      for (const p of placed) if (x < p.x + p.w && x + w > p.x && y < p.y + p.h && y + h > p.y) y = Math.max(4, p.y - h - 3);
      placed.push({ x, y, w, h });
      ctx.globalAlpha = Math.min(1, a.bubble.left * 4);
      const accent = a.bubble.tone === 'good' ? '#17693a' : a.bubble.tone === 'bad' ? '#ad231b' : '#44515a';
      roundRect(ctx, x, y, w, h, 9);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      const tail = Math.min(x + w - 14, Math.max(x + 14, head.x));
      if (y + h <= head.y) {
        ctx.beginPath();
        ctx.moveTo(tail - 5, y + h - 0.8);
        ctx.lineTo(tail, y + h + 5);
        ctx.lineTo(tail + 5, y + h - 0.8);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(tail - 5, y + h);
        ctx.lineTo(tail, y + h + 5);
        ctx.lineTo(tail + 5, y + h);
        ctx.stroke();
      }
      ctx.fillStyle = '#11181c';
      lines.forEach((l, i) => ctx.fillText(l, x + 9, y + 13.5 + i * 15));
      ctx.globalAlpha = 1;
    }
  }

  private wrap(text: string, max: number): string[] {
    const lines: string[] = [];
    let line = '';
    for (const word of text.split(' ')) {
      const next = line === '' ? word : `${line} ${word}`;
      if (this.ctx.measureText(next).width > max && line !== '') {
        lines.push(line);
        line = word;
      } else line = next;
    }
    lines.push(line);
    return lines;
  }

  private drawPopup(x: number, y: number, text: string, age: number): void {
    const { ctx } = this;
    // Start clear of the one-line goodbye bubble that shows at the same moment.
    const head = this.toScreen(iso(x, y, 42));
    const p = { x: head.x, y: Math.max(14, head.y - 46 - age * 14) };
    ctx.globalAlpha = Math.max(0, Math.min(1, (1.8 - age) * 2));
    ctx.font = '750 17px Archivo, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#ffffff';
    ctx.strokeText(`+${text}`, p.x, p.y);
    ctx.fillStyle = '#17693a';
    ctx.fillText(`+${text}`, p.x, p.y);
    ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
  }
}
