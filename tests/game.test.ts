import { describe, expect, it } from 'vitest';
import { CATEGORIES, defaultOsDraft, defaultRecipe, starterParts, type GameState } from '../src/engine';
import {
  archivePortfolio,
  assignDevice,
  cloneToBench,
  createPart,
  createPortfolio,
  discontinueDevice,
  endDay,
  foundCompany,
  manufacture,
  newBench,
  openOnBench,
  placeFixture,
  publishOs,
  recordReview,
  recordSale,
  recordVisitor,
  releaseFromBench,
  sellFixture,
  setBench,
  setClock,
  takeLoan,
  upgradeRoom,
  type Outcome,
} from '../src/store/actions';
import { createInitialState, SCHEMA_VERSION } from '../src/store/initialState';
import { BACKUP_KEY, loadGame, parseSave, SAVE_KEY } from '../src/store/persistence';
import { StoreSimulation } from '../src/sim/StoreSimulation';

const must = (o: Outcome): GameState => {
  if (!o.ok) throw new Error(o.reason);
  return o.state;
};
const found = (starterKit: boolean): GameState => must(foundCompany(createInitialState(), { name: 'Test Co', currency: 'USD', starterKit }));

const play = (start: GameState, days: number, seed: number): GameState => {
  let state = start;
  const sim = new StoreSimulation(
    {
      getState: () => state,
      onVisitor: () => { state = recordVisitor(state); },
      onSale: (id, buyer) => {
        const o = recordSale(state, id, buyer);
        if (o.ok) state = o.state;
        return o.ok;
      },
      onReview: (r) => { state = recordReview(state, r); },
      onClock: (m) => { state = setClock(state, m); },
      onDayEnd: () => { state = endDay(state); },
    },
    seed,
  );
  while (state.clock.day < start.clock.day + days) sim.step(0.1);
  return state;
};

describe('the whole loop', () => {
  it('goes from an empty garage to a sale without the starter kit', () => {
    let s = found(false);
    const part = createPart(s, { ...defaultRecipe('phone', 'cpu'), name: 'K1' });
    s = must(part);
    const partId = part.ok ? (part.id as string) : '';
    const os = publishOs(s, { ...defaultOsDraft(), name: 'Kiln' });
    s = must(os);
    s = must(newBench(s, 'phone'));
    s = must(setBench(s, { ...s.bench.build, name: 'One', parts: { ...starterParts('phone', 'midrange'), cpu: partId }, osId: os.ok ? (os.id as string) : null, price: 379 }));
    const released = releaseFromBench(s, 10);
    s = must(released);
    const deviceId = released.ok ? (released.id as string) : '';
    const placed = placeFixture(s, 'pedestal', 2, 2, 0);
    s = must(placed);
    s = must(assignDevice(s, placed.ok ? (placed.id as string) : '', 0, deviceId));
    const after = play(s, 3, 7);
    const device = after.devices.find((d) => d.id === deviceId);
    expect(device?.unitsSold).toBeGreaterThan(0);
    expect(device?.stock).toBe(10 - (device?.unitsSold ?? 0));
    expect(after.ledger.some((l) => l.kind === 'sale')).toBe(true);
    expect(after.reviews.length).toBeGreaterThan(0);
  });

  it('keeps the starter company healthy with sensible restocking', () => {
    for (const seed of [1, 2, 3]) {
      let s = found(true);
      const from = s.cash;
      for (let day = 0; day < 12; day++) {
        for (const d of s.devices) if (d.status === 'active' && d.stock < 4) { const o = manufacture(s, d.id, 10); if (o.ok) s = o.state; }
        s = play(s, 1, seed * 100 + day);
      }
      const visitors = s.history.reduce((n, h) => n + h.visitors, 0);
      const units = s.history.reduce((n, h) => n + h.units, 0);
      expect(s.cash).toBeGreaterThan(from * 0.9);
      expect(units / visitors).toBeGreaterThan(0.12);
      expect(units / visitors).toBeLessThan(0.7);
    }
  });
});

describe('releasing', () => {
  it('opens the portfolio the device went into', () => {
    const s = found(true);
    const build = { ...must(cloneToBench(s, 'dev_phone')).bench.build, name: 'Studio Phone', portfolioId: 'pf_creator' };
    const released = must(releaseFromBench(must(setBench({ ...s, bench: { ...s.bench, editingId: null } }, build)), 0));
    expect(released.activePortfolioId).toBe('pf_creator');
    expect(released.devices.find((d) => d.name === 'Studio Phone')?.status).toBe('active');
  });
});

describe('guardrails', () => {
  it('refuses to release an incomplete device and says why', () => {
    const s = must(newBench(found(true), 'phone'));
    const o = releaseFromBench(s, 1);
    expect(o).toMatchObject({ ok: false });
    if (!o.ok) expect(o.reason).toContain('SoC is empty');
  });
  it('locks published hardware but lets you clone it', () => {
    const s = found(true);
    expect(openOnBench(s, 'dev_phone').ok).toBe(false);
    expect(must(cloneToBench(s, 'dev_phone')).bench.build.name).toBe('Arc One 2');
  });
  it('never displays drafts and clears displays on discontinue and archive', () => {
    const s = found(true);
    expect(assignDevice(s, 'fix_s2', 1, 'dev_pc').ok).toBe(false);
    const gone = must(discontinueDevice(s, 'dev_phone'));
    expect(gone.fixtures.flatMap((f) => f.deviceIds)).not.toContain('dev_phone');
    const archived = must(archivePortfolio(s, 'pf_creator'));
    expect(archived.fixtures.flatMap((f) => f.deviceIds)).not.toContain('dev_laptop');
  });
  it('keeps one checkout and one open portfolio', () => {
    const s = found(false);
    expect(sellFixture(s, 'fix_checkout').ok).toBe(false);
    expect(placeFixture(s, 'checkout', 1, 1, 0).ok).toBe(false);
    expect(archivePortfolio(s, 'pf_core').ok).toBe(false);
    expect(createPortfolio(s, 'everyday core', '').ok).toBe(false);
  });
  it('blocks spending more than the company has', () => {
    const s = { ...found(true), cash: 100 };
    expect(manufacture(s, 'dev_laptop', 25).ok).toBe(false);
    expect(createPart(s, { ...defaultRecipe('watch', 'cpu'), name: 'Z' }).ok).toBe(false);
    expect(takeLoan(s).ok).toBe(true);
  });
  it('keeps every fixture legal when the store grows', () => {
    const s = { ...found(true), level: 6, cash: 1e6 };
    const big = must(upgradeRoom(must(upgradeRoom(s))));
    expect(big.room.tier).toBe(3);
    expect(parseSave(JSON.stringify(big)).fixtures).toHaveLength(s.fixtures.length);
  });
});

describe('persistence', () => {
  const memory = (start: Record<string, string> = {}) => {
    const map = new Map(Object.entries(start));
    return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) };
  };
  it('round-trips a played company exactly', () => {
    const s = play(found(true), 2, 5);
    expect(parseSave(JSON.stringify(s))).toEqual(JSON.parse(JSON.stringify(s)));
  });
  it('upgrades a version 1 save', () => {
    const { portfolios, activePortfolioId, loanBalance, pendingReturns, ...old } = found(true);
    void portfolios; void activePortfolioId; void loanBalance; void pendingReturns;
    const v1 = { ...old, schemaVersion: 1, devices: old.devices.map(({ portfolioId, ...d }) => { void portfolioId; return d; }) };
    const s = parseSave(JSON.stringify(v1));
    expect(s.schemaVersion).toBe(SCHEMA_VERSION);
    expect(s.portfolios).toHaveLength(1);
    expect(s.devices.every((d) => d.portfolioId === 'pf_core')).toBe(true);
    expect(s.loanBalance).toBe(0);
  });
  it('repairs dangling references instead of crashing', () => {
    const s = found(true);
    const broken = { ...s, systems: [], parts: [], fixtures: [...s.fixtures, { id: 'x', kind: 'nope', x: 0, y: 0, rot: 0, deviceIds: [] }] };
    const fixed = parseSave(JSON.stringify(broken));
    expect(fixed.devices.every((d) => d.status === 'draft' && d.osId === null)).toBe(true);
    expect(fixed.fixtures.every((f) => f.deviceIds.every((id) => id === null))).toBe(true);
    expect(fixed.devices.every((d) => Object.keys(d.parts).length <= CATEGORIES[d.category].slots.length)).toBe(true);
  });
  it('keeps a copy of a save it cannot read, and rejects foreign files', () => {
    const storage = memory({ [SAVE_KEY]: '{broken' });
    const result = loadGame(storage);
    expect(result.problem).not.toBeNull();
    expect(storage.getItem(BACKUP_KEY)).toBe('{broken');
    expect(() => parseSave('{"hello":1}')).toThrow('not a FoundryOS save');
    expect(() => parseSave(JSON.stringify({ schemaVersion: 999 }))).toThrow('newer version');
  });
});
