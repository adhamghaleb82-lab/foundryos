/**
 * The shop floor. Knows nothing about React or the canvas: it moves shoppers
 * through a grid and reports sales, reviews and time to a host.
 */
import { calculateNpcWillingness, createShopper, loveLine, mehLine, missingLine, PERSONAS, priceLine, writeReview, type Shopper, type Willingness } from '../engine/npc';
import { statsForBuild } from '../engine/devices';
import { calculateStoreAppeal, entryCell, FloorGrid, roomSpec, type Cell } from '../engine/storefront';
import { createRng, lerp, type Rng } from '../engine/math';
import type { Device, GameState, OperatingSystem, PersonaId } from '../engine/types';
import type { NewReview } from '../store/actions';
import { CLOSING_MINUTE, OPENING_MINUTE } from '../store/initialState';

/** Real seconds per game day at 1x. */
export const DAY_SECONDS = 120;
const MAX_SHOPPERS = 14;
const PAY_SECONDS = 1.5;
const CLOCK_STEP_MINUTES = 10;

export interface SimHost {
  getState: () => GameState;
  onVisitor: () => void;
  /** Returns false when the unit could not be sold, e.g. the last one just went. */
  onSale: (deviceId: string, buyer: { persona: PersonaId; review: NewReview | null; defective: boolean }) => boolean;
  onReview: (review: NewReview) => void;
  onClock: (minute: number) => void;
  onDayEnd: () => void;
}

export type Phase = 'arriving' | 'walking' | 'browsing' | 'queueing' | 'paying' | 'leaving' | 'gone';

export interface Agent {
  id: number;
  shopper: Shopper;
  /** Position in cells. Whole numbers plus 0.5 are cell centres. */
  x: number;
  y: number;
  path: Cell[];
  phase: Phase;
  timer: number;
  patience: number;
  stand: Stand | null;
  visited: string[];
  choice: { deviceId: string; will: Willingness } | null;
  bubble: { text: string; tone: 'good' | 'bad' | 'neutral'; left: number } | null;
  commented: boolean;
  bought: boolean;
  opacity: number;
  stride: number;
  facing: 1 | -1;
  look: number;
}

interface Stand {
  key: string;
  fixtureId: string;
  deviceId: string;
}

export interface SalePopup {
  id: number;
  x: number;
  y: number;
  amount: number;
  age: number;
}

const centre = (c: Cell): { x: number; y: number } => ({ x: c.x + 0.5, y: c.y + 0.5 });

export class StoreSimulation {
  agents: Agent[] = [];
  popups: SalePopup[] = [];
  private readonly host: SimHost;
  private readonly rng: Rng;
  private grid: FloorGrid;
  private layoutKey = '';
  private queue: number[] = [];
  private nextAgent = 1;
  private nextPopup = 1;
  private untilNextShopper = 1;
  private minute: number;
  private sentMinute: number;

  constructor(host: SimHost, seed = Date.now()) {
    this.host = host;
    this.rng = createRng(seed);
    const state = host.getState();
    this.grid = new FloorGrid(state.room, state.fixtures);
    this.minute = state.clock.minute;
    this.sentMinute = this.minute;
  }

  /** Send everyone home. Used when the room is rearranged or a save is loaded. */
  clear(): void {
    this.agents = [];
    this.queue = [];
    this.popups = [];
    this.untilNextShopper = 0.6;
    this.minute = this.host.getState().clock.minute;
    this.sentMinute = this.minute;
  }

  /** Advance the shop. `seconds` is real time already multiplied by game speed. */
  step(seconds: number): void {
    // Long frames are split so shoppers never skip through a wall.
    let left = Math.min(seconds, 1);
    while (left > 0) {
      const dt = Math.min(left, 0.05);
      this.tick(dt);
      left -= dt;
    }
  }

  private tick(dt: number): void {
    this.syncLayout();
    this.advanceClock(dt);
    this.spawn(dt);
    for (const agent of this.agents) this.updateAgent(agent, dt);
    this.agents = this.agents.filter((a) => a.phase !== 'gone');
    for (const p of this.popups) p.age += dt;
    this.popups = this.popups.filter((p) => p.age < 1.8);
  }

  private syncLayout(): void {
    const { room, fixtures } = this.host.getState();
    const key = `${room.tier}|${fixtures.map((f) => `${f.kind}${f.x},${f.y},${f.rot}`).join(';')}`;
    if (key === this.layoutKey) return;
    const first = this.layoutKey === '';
    this.layoutKey = key;
    this.grid = new FloorGrid(room, fixtures);
    if (!first) this.clear();
  }

  private advanceClock(dt: number): void {
    this.minute += (dt / DAY_SECONDS) * (CLOSING_MINUTE - OPENING_MINUTE);
    if (this.minute >= CLOSING_MINUTE) {
      this.host.onDayEnd();
      this.minute = OPENING_MINUTE;
      this.sentMinute = OPENING_MINUTE;
    } else if (this.minute - this.sentMinute >= CLOCK_STEP_MINUTES) {
      this.sentMinute = this.minute;
      this.host.onClock(Math.floor(this.minute));
    }
  }

  private spawn(dt: number): void {
    this.untilNextShopper -= dt;
    if (this.untilNextShopper > 0) return;
    const state = this.host.getState();
    const appeal = calculateStoreAppeal(state);
    this.untilNextShopper = (DAY_SECONDS / appeal.visitorsPerDay) * lerp(0.55, 1.45, this.rng());
    if (this.agents.length >= MAX_SHOPPERS) return;

    const shopper = createShopper(this.rng);
    const entry = entryCell(state.room);
    this.agents.push({
      id: this.nextAgent++,
      shopper,
      x: entry.x + 0.5,
      y: roomSpec(state.room).rows + 1.4,
      path: [entry],
      phase: 'arriving',
      timer: 0,
      patience: shopper.patienceSeconds * appeal.patience,
      stand: null,
      visited: [],
      choice: null,
      bubble: null,
      commented: false,
      bought: false,
      opacity: 0,
      stride: this.rng() * 6,
      facing: 1,
      look: Math.floor(this.rng() * 1000),
    });
    this.host.onVisitor();
  }

  private stands(state: GameState): Stand[] {
    return state.fixtures.flatMap((f) =>
      f.deviceIds.flatMap((deviceId, i) => (deviceId === null ? [] : [{ key: `${f.id}:${i}`, fixtureId: f.id, deviceId }])),
    );
  }

  private say(agent: Agent, text: string, tone: 'good' | 'bad' | 'neutral', seconds = 2.6): void {
    agent.bubble = { text, tone, left: seconds };
  }

  private cellOf(agent: Agent): Cell {
    const { rows } = this.grid;
    return { x: Math.floor(agent.x), y: Math.min(rows - 1, Math.floor(agent.y)) };
  }

  private walkTo(agent: Agent, goals: Cell[]): boolean {
    const path = this.grid.findPath(this.cellOf(agent), goals);
    if (!path) return false;
    agent.path = path.slice(path.length > 1 ? 1 : 0);
    return true;
  }

  private updateAgent(agent: Agent, dt: number): void {
    if (agent.bubble) {
      agent.bubble.left -= dt;
      if (agent.bubble.left <= 0) agent.bubble = null;
    }
    agent.opacity = agent.phase === 'leaving' && agent.path.length === 0 ? Math.max(0, agent.opacity - dt * 3) : Math.min(1, agent.opacity + dt * 3);
    if (agent.phase !== 'leaving' && agent.phase !== 'paying') agent.patience -= dt;

    const arrived = this.move(agent, dt);
    switch (agent.phase) {
      case 'arriving':
        if (arrived) this.chooseStand(agent);
        break;
      case 'walking':
        if (arrived) {
          agent.phase = 'browsing';
          agent.timer = lerp(2.2, 3.8, this.rng());
          agent.commented = false;
          this.faceFixture(agent);
        }
        break;
      case 'browsing':
        this.browse(agent, dt);
        break;
      case 'queueing':
        this.waitInLine(agent, arrived);
        break;
      case 'paying':
        agent.timer -= dt;
        if (agent.timer <= 0) this.pay(agent);
        break;
      case 'leaving':
        if (arrived && agent.opacity <= 0) agent.phase = 'gone';
        break;
      case 'gone':
        break;
    }
  }

  private move(agent: Agent, dt: number): boolean {
    let budget = PERSONAS[agent.shopper.persona].walkSpeed * dt;
    while (budget > 0) {
      const next = agent.path[0];
      if (!next) return true;
      const goal = centre(next);
      const dx = goal.x - agent.x;
      const dy = goal.y - agent.y;
      const distance = Math.hypot(dx, dy);
      if (distance > 0.001) agent.facing = dx - dy >= 0 ? 1 : -1;
      if (distance <= budget) {
        agent.x = goal.x;
        agent.y = goal.y;
        agent.path.shift();
        budget -= distance;
        agent.stride += distance * 5;
      } else {
        agent.x += (dx / distance) * budget;
        agent.y += (dy / distance) * budget;
        agent.stride += budget * 5;
        return false;
      }
    }
    return agent.path.length === 0;
  }

  private faceFixture(agent: Agent): void {
    const fixture = this.host.getState().fixtures.find((f) => f.id === agent.stand?.fixtureId);
    if (fixture) agent.facing = fixture.x + 0.5 - agent.x - (fixture.y + 0.5 - agent.y) >= 0 ? 1 : -1;
  }

  /** Decide where to look next, or give up with a reason. */
  private chooseStand(agent: Agent): void {
    const state = this.host.getState();
    const all = this.stands(state);
    if (all.length === 0) {
      this.say(agent, 'There is nothing on display', 'bad');
      this.maybeReview(agent, 0.6, 'empty_store', null);
      this.leave(agent);
      return;
    }
    const deviceOf = (s: Stand): Device | undefined => state.devices.find((d) => d.id === s.deviceId && d.status === 'active');
    const wanted = all.filter((s) => deviceOf(s)?.category === agent.shopper.wants && !agent.visited.includes(s.deviceId));
    const inStock = wanted.filter((s) => (deviceOf(s)?.stock ?? 0) > 0);

    if (inStock.length > 0 && agent.visited.length < 3 && agent.patience > 0) {
      const stand = inStock[Math.floor(this.rng() * inStock.length)] as Stand;
      if (this.goToStand(agent, stand)) return;
    }
    if (agent.visited.length === 0) {
      const soldOut = wanted[0];
      const browse = soldOut ?? all[Math.floor(this.rng() * all.length)];
      if (browse && this.goToStand(agent, browse)) return;
    }
    this.leave(agent);
  }

  private goToStand(agent: Agent, stand: Stand): boolean {
    const fixture = this.host.getState().fixtures.find((f) => f.id === stand.fixtureId);
    if (!fixture || !this.walkTo(agent, this.spread(this.grid.accessCells(fixture)))) return false;
    agent.stand = stand;
    agent.phase = 'walking';
    return true;
  }

  /** Prefer an access cell nobody is standing on. */
  private spread(cells: Cell[]): Cell[] {
    const free = cells.filter((c) => !this.agents.some((a) => a.phase === 'browsing' && Math.floor(a.x) === c.x && Math.floor(a.y) === c.y));
    const pool = free.length > 0 ? free : cells;
    const one = pool[Math.floor(this.rng() * pool.length)];
    return one ? [one] : [];
  }

  private context(agent: Agent): { device: Device; os: OperatingSystem | null; will: Willingness } | null {
    const state = this.host.getState();
    const device = state.devices.find((d) => d.id === agent.stand?.deviceId);
    if (!device) return null;
    const stats = statsForBuild(device, state);
    const os = state.systems.find((o) => o.id === device.osId) ?? null;
    const appeal = calculateStoreAppeal(state);
    const will = calculateNpcWillingness(agent.shopper, device.category, stats, os, device.price, {
      conversion: appeal.conversion,
      prestige: appeal.prestige,
      reputation: state.reputation,
    });
    return { device, os, will };
  }

  private browse(agent: Agent, dt: number): void {
    agent.timer -= dt;
    const seen = this.context(agent);
    if (!seen) {
      this.chooseStand(agent);
      return;
    }
    const { device, os, will } = seen;
    const rightKind = device.category === agent.shopper.wants;

    if (!agent.commented && agent.timer < 2) {
      agent.commented = true;
      if (!rightKind) this.say(agent, missingLine(agent.shopper.wants), 'neutral');
      else if (device.stock <= 0) this.say(agent, 'Sold out already?', 'bad');
      else if (will.verdict === 'over_budget') this.say(agent, priceLine(this.rng, 'over_budget'), 'bad');
      else if (will.verdict === 'overpriced') this.say(agent, priceLine(this.rng, 'overpriced'), 'bad');
      else if (will.verdict === 'underwhelmed') this.say(agent, mehLine(this.rng, device.category, will.weakest), 'bad');
      else this.say(agent, loveLine(this.rng, device.category, will.highlight, os?.name ?? null), 'good');
    }
    if (agent.timer > 0) return;

    if (!rightKind) {
      this.maybeReview(agent, 0.3, 'no_category', null);
      this.leave(agent);
      return;
    }
    agent.visited.push(device.id);
    if (device.stock <= 0) {
      this.maybeReview(agent, 0.5, 'sold_out', null);
      this.leave(agent);
      return;
    }
    if (this.rng() < will.probability) {
      agent.choice = { deviceId: device.id, will };
      this.say(agent, 'I will take it', 'good', 1.8);
      this.queue.push(agent.id);
      agent.phase = 'queueing';
      this.placeInLine(agent);
      return;
    }
    const before = agent.phase;
    this.chooseStand(agent);
    if (agent.phase === 'leaving' && before === 'browsing') {
      this.maybeReview(agent, 0.35, will.verdict === 'underwhelmed' ? 'quality' : 'price', will);
    }
  }

  private lineCells(): Cell[] {
    const state = this.host.getState();
    const checkout = state.fixtures.find((f) => f.kind === 'checkout');
    if (!checkout) return [];
    return this.grid.findPath(entryCell(state.room), this.grid.accessCells(checkout)) ?? [];
  }

  private placeInLine(agent: Agent): void {
    const line = this.lineCells();
    const index = this.queue.indexOf(agent.id);
    const spot = line[Math.max(0, line.length - 1 - index)];
    if (spot) this.walkTo(agent, [spot]);
  }

  private waitInLine(agent: Agent, arrived: boolean): void {
    if (agent.patience <= -8) {
      this.queue = this.queue.filter((id) => id !== agent.id);
      this.say(agent, 'This queue is too slow', 'bad');
      this.maybeReview(agent, 0.8, 'queue', null);
      this.leave(agent);
      this.moveLineUp();
      return;
    }
    if (arrived && this.queue[0] === agent.id) {
      agent.phase = 'paying';
      agent.timer = PAY_SECONDS;
    }
  }

  private moveLineUp(): void {
    for (const id of this.queue) {
      const agent = this.agents.find((a) => a.id === id);
      if (agent && agent.phase === 'queueing') this.placeInLine(agent);
    }
  }

  private pay(agent: Agent): void {
    this.queue = this.queue.filter((id) => id !== agent.id);
    const state = this.host.getState();
    const device = state.devices.find((d) => d.id === agent.choice?.deviceId);
    if (device && agent.choice) {
      const stats = statsForBuild(device, state);
      const os = state.systems.find((o) => o.id === device.osId) ?? null;
      const defective = this.rng() < stats.returnRate;
      const review =
        !defective && this.rng() < 0.65
          ? writeReview(this.rng, agent.shopper, { reason: 'purchase', device, stats, os, will: agent.choice.will })
          : null;
      const sold = this.host.onSale(device.id, { persona: agent.shopper.persona, review, defective });
      if (sold) {
        agent.bought = true;
        this.say(agent, review && review.rating >= 5 ? 'Best purchase this year' : 'Thanks, see you soon', 'good', 2.2);
        this.popups.push({ id: this.nextPopup++, x: agent.x, y: agent.y, amount: device.price, age: 0 });
      } else {
        this.say(agent, 'Someone got the last one', 'bad');
        this.maybeReview(agent, 0.5, 'sold_out', null);
      }
    }
    this.leave(agent);
    this.moveLineUp();
  }

  private maybeReview(agent: Agent, chance: number, reason: NewReview['reason'], will: Willingness | null): void {
    if (this.rng() > chance) return;
    const state = this.host.getState();
    const device = reason === 'no_category' || reason === 'empty_store' ? null : (state.devices.find((d) => d.id === agent.stand?.deviceId) ?? null);
    const stats = device ? statsForBuild(device, state) : null;
    const os = device ? (state.systems.find((o) => o.id === device.osId) ?? null) : null;
    this.host.onReview(writeReview(this.rng, agent.shopper, { reason, device, stats, os, will }));
  }

  private leave(agent: Agent): void {
    const state = this.host.getState();
    const entry = entryCell(state.room);
    agent.phase = 'leaving';
    agent.stand = null;
    if (!this.walkTo(agent, [entry])) agent.path = [entry];
    agent.path = [...agent.path, { x: entry.x, y: entry.y + 1 }, { x: entry.x, y: entry.y + 2 }];
  }
}
