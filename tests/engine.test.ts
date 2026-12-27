import { describe, expect, it } from 'vitest';
import {
  ARCHITECTURES,
  batchCost,
  calculateCustomPart,
  calculateDeviceStats,
  calculateNpcWillingness,
  calculateStoreAppeal,
  CATALOG,
  CATEGORIES,
  CATEGORY_IDS,
  catalogId,
  checkOsCompatibility,
  createRng,
  createShopper,
  defaultOsDraft,
  defaultRecipe,
  findOpenSpot,
  formatMoney,
  formatMoneyTag,
  getCatalogPart,
  makeEmptyBuild,
  materialsFor,
  placementProblem,
  recommendedThresholds,
  runBootTest,
  runOsQa,
  shareableWith,
  starterParts,
  STARTER_BLUEPRINTS,
  suggestPrice,
  TIERS,
  validateDevice,
  validateHardware,
  type OperatingSystem,
  type OsDraft,
  type Part,
} from '../src/engine';
import { createInitialState } from '../src/store/initialState';
import { applyStarterKit } from '../src/engine/starter';

const makeOs = (change: Partial<OsDraft> = {}): OperatingSystem => {
  const draft: OsDraft = { ...defaultOsDraft(), name: 'Test OS', targets: [...CATEGORY_IDS], ...change };
  const full = { ...draft, thresholds: change.thresholds ?? recommendedThresholds(draft) };
  return { ...full, id: 'os_t', stability: runOsQa(full, 6, []).stability, publishedDay: 1, archived: false };
};
const library = { parts: [] as Part[], systems: [makeOs()] };

describe('shop floor helpers', () => {
  it('suggests a legal, visible spot for every kind of furniture', () => {
    const s = applyStarterKit({ ...createInitialState(), founded: true });
    for (const kind of ['table', 'pedestal', 'fern', 'poster'] as const) {
      const spot = findOpenSpot(kind, s.room, s.fixtures);
      expect(spot, kind).not.toBeNull();
      if (spot) expect(placementProblem(spot, s.room, s.fixtures)).toBeNull();
    }
    const spot = findOpenSpot('pedestal', s.room, s.fixtures);
    expect((spot?.x ?? 0) + (spot?.y ?? 0)).toBeGreaterThan(3);
  });
  it('shortens price tags without losing the amount', () => {
    expect(formatMoneyTag(439, 'USD')).toBe('$439');
    expect(formatMoneyTag(439, 'EGP')).toBe('21.1K');
  });
});

describe('catalog', () => {
  it('has four tiers for every slot of every device class', () => {
    for (const c of CATEGORY_IDS) for (const s of CATEGORIES[c].slots) for (const t of TIERS) expect(getCatalogPart(catalogId(c, s.id, t)), `${c}/${s.id}/${t}`).toBeDefined();
    const slots = CATEGORY_IDS.reduce((n, c) => n + CATEGORIES[c].slots.length, 0);
    expect(CATALOG).toHaveLength(slots * TIERS.length);
  });
  it('trades cost and yield for performance as tiers rise', () => {
    for (const c of CATEGORY_IDS) {
      for (const s of CATEGORIES[c].slots) {
        const row = TIERS.map((t) => getCatalogPart(catalogId(c, s.id, t)) as Part);
        for (let i = 1; i < row.length; i++) {
          expect((row[i] as Part).cost).toBeGreaterThan((row[i - 1] as Part).cost);
          expect((row[i] as Part).performance).toBeGreaterThan((row[i - 1] as Part).performance);
          expect((row[i] as Part).yield).toBeLessThanOrEqual((row[i - 1] as Part).yield);
        }
      }
    }
  });
  it('scores weights that add up to one', () => {
    for (const c of CATEGORY_IDS) expect(Object.values(CATEGORIES[c].weights).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
  });
});

describe('devices', () => {
  it('builds a valid, profitable device from every stock tier', () => {
    for (const c of CATEGORY_IDS) {
      let lastScore = 0;
      for (const t of TIERS) {
        const build = { ...makeEmptyBuild(c, 'p'), name: 'X', parts: starterParts(c, t), osId: 'os_t' };
        const parts = Object.values(build.parts).map((id) => getCatalogPart(id) as Part);
        const stats = calculateDeviceStats(c, parts, library.systems[0] as OperatingSystem);
        const price = suggestPrice(stats);
        const errors = validateDevice({ ...build, price }, { ...library, devices: [], level: 6 }).filter((i) => i.severity === 'error');
        expect(errors, `${c} ${t}`).toEqual([]);
        expect(price, `${c} ${t} margin`).toBeGreaterThan(stats.unitCost * 1.15);
        expect(stats.overall).toBeGreaterThan(lastScore);
        lastScore = stats.overall;
      }
    }
  });
  it('explains every missing slot and a missing OS', () => {
    const issues = validateDevice(makeEmptyBuild('pc', 'p'), { ...library, devices: [], level: 1 });
    expect(issues.filter((i) => i.code === 'missing-slot')).toHaveLength(8);
    expect(issues.some((i) => i.code === 'no-os')).toBe(true);
    expect(issues.some((i) => i.code === 'name')).toBe(true);
  });
  it('blocks overheating and underpowered builds', () => {
    const hot = { ...makeEmptyBuild('laptop', 'p'), parts: { ...starterParts('laptop', 'pro'), cooling: catalogId('laptop', 'cooling', 'budget') } };
    expect(validateHardware(hot, library, 6).some((i) => i.code === 'thermal' && i.severity === 'error')).toBe(true);
    const weak = { ...makeEmptyBuild('pc', 'p'), parts: { ...starterParts('pc', 'pro'), psu: catalogId('pc', 'psu', 'budget') } };
    expect(validateHardware(weak, library, 6).some((i) => i.code === 'power' && i.severity === 'error')).toBe(true);
  });
  it('rejects a part from another device class and parts above the company level', () => {
    const wrong = { ...makeEmptyBuild('phone', 'p'), parts: { ...starterParts('phone', 'budget'), cpu: catalogId('tablet', 'cpu', 'budget') } };
    expect(validateHardware(wrong, library, 1).some((i) => i.code === 'wrong-category')).toBe(true);
    const locked = { ...makeEmptyBuild('phone', 'p'), parts: starterParts('phone', 'pro') };
    expect(validateHardware(locked, library, 1).filter((i) => i.code === 'part-level')).toHaveLength(6);
  });
  it('ships starter blueprints that pass at level 1', () => {
    for (const b of STARTER_BLUEPRINTS) {
      const issues = validateHardware({ ...makeEmptyBuild(b.category, 'p'), parts: b.parts, osId: 'os_t' }, library, 1);
      expect(issues.filter((i) => i.severity === 'error'), b.id).toEqual([]);
    }
  });
});

describe('custom parts', () => {
  it('stays finite and sane across every option', () => {
    for (const c of CATEGORY_IDS) {
      for (const s of CATEGORIES[c].slots) {
        for (const a of ARCHITECTURES[s.id]) {
          for (const m of materialsFor(s.id)) {
            for (const target of [0, 45, 100]) {
              const { part, rndCost } = calculateCustomPart({ ...defaultRecipe(c, s.id), name: 'T', architectureId: a.id, materialId: m.id, target, tuning: { clock: 5, yieldBias: -5, durability: 0 } }, 6);
              for (const v of [part.cost, part.power, part.heat, part.performance, part.yield, part.durability, rndCost, ...Object.values(part.capacity)]) {
                expect(Number.isFinite(v)).toBe(true);
                expect(v).toBeGreaterThanOrEqual(0);
              }
              expect(part.yield).toBeLessThanOrEqual(1);
            }
          }
        }
      }
    }
  });
  it('responds to each slider in the direction its label promises', () => {
    const base = defaultRecipe('phone', 'cpu');
    const at = (t: Partial<typeof base.tuning>) => calculateCustomPart({ ...base, tuning: { ...base.tuning, ...t } }, 6).part;
    expect(at({ clock: 5 }).performance).toBeGreaterThan(at({ clock: -5 }).performance);
    expect(at({ clock: 5 }).heat).toBeGreaterThan(at({ clock: -5 }).heat);
    expect(at({ yieldBias: 5 }).yield).toBeGreaterThan(at({ yieldBias: -5 }).yield);
    expect(at({ yieldBias: 5 }).cost).toBeGreaterThan(at({ yieldBias: -5 }).cost);
    expect(at({ durability: 10 }).durability).toBeGreaterThan(at({ durability: 0 }).durability);
  });
  it('refuses tuning beyond the R&D budget', () => {
    const over = calculateCustomPart({ ...defaultRecipe('phone', 'cpu'), rndBudget: 'lean', tuning: { clock: 5, yieldBias: 5, durability: 5 } }, 1);
    expect(over.issues.some((i) => i.code === 'points')).toBe(true);
  });
  it('only offers sharing between classes that have the slot', () => {
    for (const c of CATEGORY_IDS) for (const s of CATEGORIES[c].slots) for (const other of shareableWith(c, s.id)) expect(CATEGORIES[other].slots.some((x) => x.id === s.id)).toBe(true);
  });
});

describe('operating systems', () => {
  it('passes QA with defaults once named', () => {
    const report = runOsQa({ ...defaultOsDraft(), name: 'Kiln' }, 1, []);
    expect(report.errors).toBe(0);
  });
  it('offers fixes that clear their own check', () => {
    const broken: OsDraft = {
      ...defaultOsDraft(),
      name: 'Kiln',
      version: 'one',
      targets: ['phone', 'watch'],
      features: { battery: 5, scheduler: 5, ai: 5, security: 1, customization: 5, bundledApps: 4 },
    };
    let draft = broken;
    for (let i = 0; i < 30; i++) {
      const next = runOsQa(draft, 1, []).checks.find((c) => c.status !== 'pass' && c.fix);
      if (!next?.fix) break;
      draft = next.fix.draft;
    }
    const report = runOsQa(draft, 1, []);
    expect(report.checks.filter((c) => c.status !== 'pass')).toEqual([]);
  });
  it('refuses unsupported classes and thin memory with a reason', () => {
    const phoneOnly = makeOs({ targets: ['phone'] });
    expect(checkOsCompatibility(phoneOnly, 'watch', []).status).toBe('incompatible');
    const heavy = makeOs({ features: { battery: 0, scheduler: 0, ai: 5, security: 5, customization: 5, bundledApps: 5 } });
    const parts = Object.values(starterParts('phone', 'budget')).map((id) => getCatalogPart(id) as Part);
    const result = checkOsCompatibility(heavy, 'phone', parts);
    expect(result.status).toBe('incompatible');
    expect(result.reasons[0]).toContain('RAM');
  });
  it('boots on compatible hardware only', () => {
    const build = { ...makeEmptyBuild('phone', 'p'), parts: starterParts('phone', 'midrange'), osId: 'os_t' };
    const test = runBootTest(build, library);
    expect(test?.bootSeconds).toBeGreaterThan(2);
    expect(runBootTest({ ...build, parts: {} }, library)).toBeNull();
  });
});

describe('shoppers and store', () => {
  const state = applyStarterKit({ ...createInitialState(), founded: true, companyName: 'T' });
  const phone = state.devices.find((d) => d.id === 'dev_phone');
  it('wants a device less as its price rises, and never past budget', () => {
    if (!phone) throw new Error('missing starter phone');
    const parts = Object.values(phone.parts).map((id) => getCatalogPart(id) ?? (state.parts.find((p) => p.id === id) as Part));
    const stats = calculateDeviceStats('phone', parts, state.systems[0] as OperatingSystem);
    const shopper = { ...createShopper(createRng(1)), budget: 5000 };
    const store = { conversion: 50, prestige: 50, reputation: 50 };
    const at = (price: number) => calculateNpcWillingness(shopper, 'phone', stats, state.systems[0] as OperatingSystem, price, store).probability;
    expect(at(200)).toBeGreaterThan(at(400));
    expect(at(400)).toBeGreaterThan(at(900));
    expect(calculateNpcWillingness({ ...shopper, budget: 100 }, 'phone', stats, null, 200, store)).toMatchObject({ probability: 0, verdict: 'over_budget' });
  });
  it('places every starter fixture legally', () => {
    for (const f of state.fixtures) expect(placementProblem(f, state.room, state.fixtures), f.id).toBeNull();
  });
  it('keeps the doorway clear and every stand reachable', () => {
    expect(placementProblem({ id: 'n', kind: 'fern', x: 4, y: 6, rot: 0, deviceIds: [] }, state.room, state.fixtures)).toContain('doorway');
    const wall = [0, 1, 2, 3, 5, 6].map((x, i) => ({ id: `w${i}`, kind: 'fern' as const, x, y: 4, rot: 0 as const, deviceIds: [] }));
    const base = [{ id: 'c', kind: 'checkout' as const, x: 5, y: 1, rot: 0 as const, deviceIds: [] }];
    expect(placementProblem({ id: 'a', kind: 'fern', x: 7, y: 4, rot: 0, deviceIds: [] }, state.room, [...base, ...wall])).toBeNull();
    expect(placementProblem({ id: 'b', kind: 'fern', x: 4, y: 4, rot: 0, deviceIds: [] }, state.room, [...base, ...wall, { id: 'a', kind: 'fern', x: 7, y: 4, rot: 0, deviceIds: [] }])).toContain('could not reach');
  });
  it('scores a furnished shop above an empty one', () => {
    const bare = calculateStoreAppeal({ ...state, fixtures: state.fixtures.slice(0, 1) });
    const full = calculateStoreAppeal(state);
    expect(full.traffic).toBeGreaterThan(bare.traffic);
    expect(full.conversion).toBeGreaterThan(bare.conversion);
  });
});

describe('money', () => {
  it('discounts larger batches', () => {
    expect(batchCost(100, 1)).toBe(100);
    expect(batchCost(100, 25)).toBeLessThan(2500);
  });
  it('converts for display', () => {
    expect(formatMoney(1249, 'USD')).toBe('$1,249');
    expect(formatMoney(100, 'EGP')).toMatch(/4,800/);
  });
});
