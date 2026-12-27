import { clamp, round } from './math';
import type { Device, Fixture, FixtureKind, GameState, Portfolio, Room } from './types';
import { statsForBuild } from './devices';

export interface RoomTier {
  tier: number;
  label: string;
  cols: number;
  rows: number;
  rentPerDay: number;
  upgradeCost: number;
  minLevel: number;
  /** Shoppers per day at zero and at full traffic appeal. */
  visitors: readonly [number, number];
}

export const ROOM_TIERS: RoomTier[] = [
  { tier: 1, label: 'Corner shop', cols: 8, rows: 7, rentPerDay: 180, upgradeCost: 0, minLevel: 1, visitors: [10, 34] },
  { tier: 2, label: 'High street', cols: 10, rows: 8, rentPerDay: 420, upgradeCost: 18000, minLevel: 2, visitors: [14, 46] },
  { tier: 3, label: 'Flagship store', cols: 12, rows: 10, rentPerDay: 900, upgradeCost: 60000, minLevel: 4, visitors: [18, 62] },
];

export const roomSpec = (room: Pick<Room, 'tier'>): RoomTier =>
  ROOM_TIERS.find((t) => t.tier === room.tier) ?? (ROOM_TIERS[0] as RoomTier);

export interface FixtureSpec {
  kind: FixtureKind;
  label: string;
  group: 'Display' | 'Comfort' | 'Lighting' | 'Greenery' | 'Signage' | 'Wall';
  mount: 'floor' | 'wall';
  w: number;
  d: number;
  /** How many devices it can show. */
  stands: number;
  price: number;
  upkeep: number;
  minLevel: number;
  traffic: number;
  conversion: number;
  prestige: number;
  note: string;
}

export const FIXTURES: Record<FixtureKind, FixtureSpec> = {
  table: { kind: 'table', label: 'Display table', group: 'Display', mount: 'floor', w: 2, d: 1, stands: 2, price: 900, upkeep: 4, minLevel: 1, traffic: 2, conversion: 3, prestige: 2, note: 'Shows two devices.' },
  pedestal: { kind: 'pedestal', label: 'Pedestal', group: 'Display', mount: 'floor', w: 1, d: 1, stands: 1, price: 650, upkeep: 3, minLevel: 1, traffic: 3, conversion: 2, prestige: 5, note: 'Shows one device in the spotlight.' },
  kiosk: { kind: 'kiosk', label: 'Demo kiosk', group: 'Display', mount: 'floor', w: 1, d: 1, stands: 1, price: 1600, upkeep: 9, minLevel: 1, traffic: 3, conversion: 9, prestige: 3, note: 'Shoppers try one device. Best for conversion.' },
  checkout: { kind: 'checkout', label: 'Checkout counter', group: 'Comfort', mount: 'floor', w: 2, d: 1, stands: 0, price: 0, upkeep: 0, minLevel: 1, traffic: 0, conversion: 4, prestige: 1, note: 'Where sales happen. Every store has exactly one.' },
  bench: { kind: 'bench', label: 'Lounge bench', group: 'Comfort', mount: 'floor', w: 2, d: 1, stands: 0, price: 480, upkeep: 2, minLevel: 1, traffic: 1, conversion: 5, prestige: 3, note: 'Shoppers wait longer before leaving.' },
  stool: { kind: 'stool', label: 'Stool', group: 'Comfort', mount: 'floor', w: 1, d: 1, stands: 0, price: 160, upkeep: 1, minLevel: 1, traffic: 0, conversion: 3, prestige: 1, note: 'A small patience boost.' },
  lamp: { kind: 'lamp', label: 'Arc lamp', group: 'Lighting', mount: 'floor', w: 1, d: 1, stands: 0, price: 320, upkeep: 3, minLevel: 1, traffic: 3, conversion: 2, prestige: 4, note: 'Warm light that draws the eye.' },
  tracklight: { kind: 'tracklight', label: 'Track lights', group: 'Lighting', mount: 'wall', w: 1, d: 1, stands: 0, price: 540, upkeep: 4, minLevel: 1, traffic: 3, conversion: 4, prestige: 4, note: 'Makes displays pop.' },
  fern: { kind: 'fern', label: 'Fern', group: 'Greenery', mount: 'floor', w: 1, d: 1, stands: 0, price: 90, upkeep: 1, minLevel: 1, traffic: 1, conversion: 1, prestige: 2, note: 'Cheap and cheerful.' },
  palm: { kind: 'palm', label: 'Tall palm', group: 'Greenery', mount: 'floor', w: 1, d: 1, stands: 0, price: 260, upkeep: 2, minLevel: 1, traffic: 2, conversion: 1, prestige: 5, note: 'Fills an empty corner.' },
  sign: { kind: 'sign', label: 'Pavement sign', group: 'Signage', mount: 'floor', w: 1, d: 1, stands: 0, price: 210, upkeep: 1, minLevel: 1, traffic: 8, conversion: 0, prestige: 0, note: 'Brings people in off the street.' },
  neon: { kind: 'neon', label: 'Neon logo', group: 'Signage', mount: 'wall', w: 1, d: 1, stands: 0, price: 1900, upkeep: 8, minLevel: 2, traffic: 10, conversion: 1, prestige: 9, note: 'Visible from across the road.' },
  poster: { kind: 'poster', label: 'Launch poster', group: 'Wall', mount: 'wall', w: 1, d: 1, stands: 0, price: 140, upkeep: 0, minLevel: 1, traffic: 3, conversion: 1, prestige: 2, note: 'Advertises your latest device.' },
  shelf: { kind: 'shelf', label: 'Accessory shelf', group: 'Wall', mount: 'wall', w: 1, d: 1, stands: 0, price: 380, upkeep: 2, minLevel: 1, traffic: 1, conversion: 4, prestige: 2, note: 'Makes the range feel complete.' },
  clock: { kind: 'clock', label: 'Wall clock', group: 'Wall', mount: 'wall', w: 1, d: 1, stands: 0, price: 120, upkeep: 0, minLevel: 1, traffic: 0, conversion: 1, prestige: 2, note: 'A quiet finishing touch.' },
};

export interface Cell {
  x: number;
  y: number;
}

/** Column of the doorway, on the front-left edge of the room. */
export const entryColumn = (room: Pick<Room, 'tier'>): number => Math.floor(roomSpec(room).cols / 2);

export const entryCell = (room: Pick<Room, 'tier'>): Cell => ({
  x: entryColumn(room),
  y: roomSpec(room).rows - 1,
});

export const footprintSize = (fixture: Pick<Fixture, 'kind' | 'rot'>): { w: number; d: number } => {
  const spec = FIXTURES[fixture.kind];
  return fixture.rot === 1 && spec.mount === 'floor' ? { w: spec.d, d: spec.w } : { w: spec.w, d: spec.d };
};

export const footprintCells = (fixture: Pick<Fixture, 'kind' | 'rot' | 'x' | 'y'>): Cell[] => {
  const { w, d } = footprintSize(fixture);
  const cells: Cell[] = [];
  for (let dx = 0; dx < w; dx++) for (let dy = 0; dy < d; dy++) cells.push({ x: fixture.x + dx, y: fixture.y + dy });
  return cells;
};

/** Walkability map. True means blocked. */
export class FloorGrid {
  readonly cols: number;
  readonly rows: number;
  private readonly blocked: Uint8Array;

  constructor(room: Pick<Room, 'tier'>, fixtures: Fixture[]) {
    const spec = roomSpec(room);
    this.cols = spec.cols;
    this.rows = spec.rows;
    this.blocked = new Uint8Array(this.cols * this.rows);
    for (const f of fixtures) {
      if (FIXTURES[f.kind].mount !== 'floor') continue;
      for (const c of footprintCells(f)) if (this.inside(c)) this.blocked[c.y * this.cols + c.x] = 1;
    }
  }

  inside(c: Cell): boolean {
    return c.x >= 0 && c.y >= 0 && c.x < this.cols && c.y < this.rows;
  }

  isFree(c: Cell): boolean {
    return this.inside(c) && this.blocked[c.y * this.cols + c.x] === 0;
  }

  freeCount(): number {
    return this.blocked.reduce((n, b) => n + (b === 0 ? 1 : 0), 0);
  }

  neighbours(c: Cell): Cell[] {
    return [
      { x: c.x + 1, y: c.y },
      { x: c.x - 1, y: c.y },
      { x: c.x, y: c.y + 1 },
      { x: c.x, y: c.y - 1 },
    ].filter((n) => this.isFree(n));
  }

  /** Free cells a shopper can stand on to use a fixture. */
  accessCells(fixture: Fixture): Cell[] {
    const seen = new Set<string>();
    const out: Cell[] = [];
    for (const c of footprintCells(fixture)) {
      for (const n of this.neighbours(c)) {
        const key = `${n.x},${n.y}`;
        if (!seen.has(key)) {
          seen.add(key);
          out.push(n);
        }
      }
    }
    return out;
  }

  /** Breadth-first shortest path, including both ends. Null when unreachable. */
  findPath(from: Cell, goals: Cell[]): Cell[] | null {
    if (goals.length === 0 || !this.inside(from)) return null;
    const goalSet = new Set(goals.map((g) => g.y * this.cols + g.x));
    const start = from.y * this.cols + from.x;
    if (goalSet.has(start)) return [from];
    const previous = new Int32Array(this.cols * this.rows).fill(-1);
    previous[start] = start;
    const queue = [start];
    for (let head = 0; head < queue.length; head++) {
      const index = queue[head] as number;
      const here = { x: index % this.cols, y: Math.floor(index / this.cols) };
      for (const n of this.neighbours(here)) {
        const ni = n.y * this.cols + n.x;
        if (previous[ni] !== -1) continue;
        previous[ni] = index;
        if (goalSet.has(ni)) {
          const path: Cell[] = [];
          let at = ni;
          while (at !== start) {
            path.push({ x: at % this.cols, y: Math.floor(at / this.cols) });
            at = previous[at] as number;
          }
          path.push(from);
          return path.reverse();
        }
        queue.push(ni);
      }
    }
    return null;
  }
}

const needsAccess = (kind: FixtureKind): boolean => FIXTURES[kind].stands > 0 || kind === 'checkout';

/** Returns null when the placement is legal, otherwise the reason it is not. */
export const placementProblem = (
  candidate: Fixture,
  room: Pick<Room, 'tier'>,
  fixtures: Fixture[],
): string | null => {
  const spec = FIXTURES[candidate.kind];
  const size = roomSpec(room);
  const others = fixtures.filter((f) => f.id !== candidate.id);

  if (spec.mount === 'wall') {
    const along = candidate.rot === 0 ? candidate.x : candidate.y;
    const length = candidate.rot === 0 ? size.cols : size.rows;
    if (along < 0 || along >= length) return 'That is past the end of the wall.';
    const clash = others.some(
      (f) => FIXTURES[f.kind].mount === 'wall' && f.rot === candidate.rot && (f.rot === 0 ? f.x : f.y) === along,
    );
    return clash ? 'That stretch of wall is taken.' : null;
  }

  const cells = footprintCells(candidate);
  if (cells.some((c) => c.x < 0 || c.y < 0 || c.x >= size.cols || c.y >= size.rows)) return 'That is outside the shop floor.';
  const grid = new FloorGrid(room, others);
  if (cells.some((c) => !grid.isFree(c))) return 'Something is already there.';
  const entry = entryCell(room);
  if (cells.some((c) => c.x === entry.x && c.y >= entry.y - 1)) return 'Keep the doorway clear.';

  const all = [...others, candidate];
  const after = new FloorGrid(room, all);
  for (const f of all) {
    if (!needsAccess(f.kind)) continue;
    if (!after.findPath(entry, after.accessCells(f))) return `Shoppers could not reach the ${FIXTURES[f.kind].label.toLowerCase()}.`;
  }
  return null;
};

/** The legal spot closest to the middle of the room, where a new piece is easy to see. Null when the room is full. */
export const findOpenSpot = (kind: FixtureKind, room: Pick<Room, 'tier'>, fixtures: Fixture[]): Fixture | null => {
  const size = roomSpec(room);
  const wall = FIXTURES[kind].mount === 'wall';
  const base = { id: '__candidate', kind, deviceIds: Array<string | null>(FIXTURES[kind].stands).fill(null) };
  let best: { fixture: Fixture; distance: number } | null = null;
  for (const rot of [0, 1] as const) {
    for (let y = 0; y < size.rows; y++) {
      for (let x = 0; x < size.cols; x++) {
        if (wall && (rot === 0 ? y !== 0 : x !== 0)) continue;
        const fixture: Fixture = { ...base, x, y, rot };
        const { w, d } = footprintSize(fixture);
        // Turning a piece costs a little, so the default direction wins ties.
        const distance = Math.hypot(wall && rot === 1 ? 0 : x + w / 2 - size.cols * 0.55, wall && rot === 0 ? 0 : y + d / 2 - size.rows * 0.55) + rot * 0.6;
        if (best && distance >= best.distance) continue;
        if (placementProblem(fixture, room, fixtures) === null) best = { fixture, distance };
      }
    }
  }
  return best?.fixture ?? null;
};

export interface StoreAppeal {
  /** 0-100. */
  traffic: number;
  conversion: number;
  prestige: number;
  visitorsPerDay: number;
  rentPerDay: number;
  upkeepPerDay: number;
  /** How long shoppers wait, as a multiplier. */
  patience: number;
  /** Concrete suggestions, most useful first. */
  tips: string[];
}

export const devicesOnDisplay = (state: Pick<GameState, 'fixtures' | 'devices'>): Device[] => {
  const ids = new Set(state.fixtures.flatMap((f) => f.deviceIds).filter((id): id is string => id !== null));
  return state.devices.filter((d) => ids.has(d.id));
};

export const calculateStoreAppeal = (
  state: Pick<GameState, 'fixtures' | 'devices' | 'portfolios' | 'room' | 'reputation' | 'parts' | 'systems'>,
): StoreAppeal => {
  const size = roomSpec(state.room);
  const counts = new Map<FixtureKind, number>();
  let traffic = 16;
  let conversion = 14;
  let prestige = 8 + (state.room.tier - 1) * 10;
  let upkeep = 0;
  for (const f of state.fixtures) {
    const spec = FIXTURES[f.kind];
    const seen = counts.get(f.kind) ?? 0;
    counts.set(f.kind, seen + 1);
    // Repeating the same piece helps less each time.
    const weight = 0.72 ** seen;
    traffic += spec.traffic * weight;
    conversion += spec.conversion * weight;
    prestige += spec.prestige * weight;
    upkeep += spec.upkeep;
  }

  const shown = devicesOnDisplay(state);
  const stocked = shown.filter((d) => d.stock > 0);
  const kinds = new Set(stocked.map((d) => d.category)).size;
  const featured = new Set(state.portfolios.filter((p: Portfolio) => p.featured && !p.archived).map((p) => p.id));
  const featuredShown = stocked.filter((d) => featured.has(d.portfolioId)).length;
  traffic += kinds * 5 + Math.min(featuredShown, 4) * 2 + state.reputation * 0.32;
  conversion += Math.min(stocked.length, 6) * 4 + state.reputation * 0.12;
  if (stocked.length > 0) {
    const average = stocked.reduce((t, d) => t + statsForBuild(d, state).overall, 0) / stocked.length;
    prestige += average * 0.35;
  }

  const grid = new FloorGrid(state.room, state.fixtures);
  const openShare = grid.freeCount() / (size.cols * size.rows);
  const tips: string[] = [];
  const stands = state.fixtures.reduce((n, f) => n + f.deviceIds.length, 0);
  const emptyStands = state.fixtures.reduce((n, f) => n + f.deviceIds.filter((id) => id === null).length, 0);
  if (stands === 0) tips.push('Place a display table or pedestal so shoppers have something to look at.');
  else if (emptyStands > 0) tips.push(`${emptyStands} display ${emptyStands === 1 ? 'stand is' : 'stands are'} empty. Assign devices to them.`);
  const soldOut = shown.filter((d) => d.stock === 0).length;
  if (soldOut > 0) tips.push(`${soldOut} displayed ${soldOut === 1 ? 'device is' : 'devices are'} sold out. Build more units.`);
  if (openShare < 0.5) {
    conversion -= 10;
    tips.push('The floor feels cramped. Remove a few pieces.');
  }
  if (!counts.has('kiosk')) tips.push('Add a demo kiosk to raise conversion.');
  if (!counts.has('sign') && !counts.has('neon')) tips.push('Add signage to raise foot traffic.');
  if (!counts.has('bench') && !counts.has('stool')) tips.push('Add seating so shoppers wait longer.');
  if (kinds < 3 && stands > 0) tips.push('Show more device classes to reach more kinds of shoppers.');

  traffic = clamp(traffic, 0, 100);
  conversion = clamp(conversion, 0, 100);
  prestige = clamp(prestige, 0, 100);
  const seats = (counts.get('bench') ?? 0) * 2 + (counts.get('stool') ?? 0);
  return {
    traffic: Math.round(traffic),
    conversion: Math.round(conversion),
    prestige: Math.round(prestige),
    visitorsPerDay: Math.round(size.visitors[0] + (size.visitors[1] - size.visitors[0]) * (traffic / 100)),
    rentPerDay: size.rentPerDay,
    upkeepPerDay: upkeep,
    patience: round(1 + Math.min(seats, 6) * 0.06, 2),
    tips,
  };
};
