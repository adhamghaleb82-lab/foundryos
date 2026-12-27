import { CATEGORY_IDS, CATEGORIES } from '../engine/categories';
import { calculateCustomPart, findPart } from '../engine/parts';
import { clamp } from '../engine/math';
import { FIXTURES, placementProblem, ROOM_TIERS } from '../engine/storefront';
import { emptyShopFixtures, makeEmptyBuild } from '../engine/starter';
import type { Device, DeviceBuild, DeviceParts, Fixture, GameState, Part, SlotId } from '../engine/types';
import { createInitialState, firstPortfolio, SCHEMA_VERSION } from './initialState';

export const SAVE_KEY = 'foundryos.save';
export const BACKUP_KEY = 'foundryos.save.unreadable';

type Raw = Record<string, unknown>;
const isRecord = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const list = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter(isRecord) : []);

/**
 * Each entry upgrades a save by exactly one version. Never edit an old entry:
 * add a new one and raise SCHEMA_VERSION.
 */
export const MIGRATIONS: Record<number, (save: Raw) => Raw> = {
  // v1 had one flat device list and no portfolios.
  1: (save) => {
    const home = firstPortfolio();
    return {
      ...save,
      portfolios: Array.isArray(save.portfolios) && save.portfolios.length > 0 ? save.portfolios : [home],
      activePortfolioId: save.activePortfolioId ?? home.id,
      devices: list(save.devices).map((d) => ({ ...d, portfolioId: d.portfolioId ?? home.id })),
    };
  },
  // v2 had no loans, no delayed returns and no unit system.
  2: (save) => ({
    ...save,
    loanBalance: save.loanBalance ?? 0,
    pendingReturns: save.pendingReturns ?? [],
    settings: { units: 'metric', ...(isRecord(save.settings) ? save.settings : {}) },
  }),
};

export const migrate = (raw: unknown): Raw => {
  if (!isRecord(raw)) throw new Error('This file is not a FoundryOS save.');
  let version = typeof raw.schemaVersion === 'number' ? raw.schemaVersion : NaN;
  if (!Number.isInteger(version) || version < 1) throw new Error('This file is not a FoundryOS save.');
  if (version > SCHEMA_VERSION) throw new Error('This save comes from a newer version of FoundryOS. Reload the app to update it, then try again.');
  let save = raw;
  while (version < SCHEMA_VERSION) {
    const step = MIGRATIONS[version];
    if (!step) throw new Error(`No upgrade path from save version ${version}.`);
    save = { ...step(save), schemaVersion: version + 1 };
    version += 1;
  }
  return save;
};

const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const text = (v: unknown, fallback: string): string => (typeof v === 'string' ? v : fallback);
const oneOf = <T extends string | number>(v: unknown, options: readonly T[], fallback: T): T =>
  options.includes(v as T) ? (v as T) : fallback;

/** Drop references to things that do not exist, so a damaged save cannot crash a screen. */
export const repair = (raw: Raw): GameState => {
  const base = createInitialState();
  const merged = { ...base, ...raw } as GameState;
  const settings = isRecord(raw.settings) ? raw.settings : {};
  const clock = isRecord(raw.clock) ? raw.clock : {};
  const roomRaw = isRecord(raw.room) ? raw.room : {};

  const parts = (list(raw.parts) as unknown as Part[]).filter(
    (p) => typeof p.id === 'string' && typeof p.name === 'string' && p.recipe !== undefined && CATEGORY_IDS.includes(p.recipe.category) && CATEGORIES[p.recipe.category].slots.some((s) => s.id === p.recipe?.slot),
  ).map((p) => (typeof p.cost === 'number' && isRecord(p.capacity) ? p : { ...p, ...calculateCustomPart(p.recipe as NonNullable<Part['recipe']>, 99).part }));

  const systems = (Array.isArray(raw.systems) ? merged.systems : []).filter(
    (o) => isRecord(o) && typeof o.id === 'string' && Array.isArray(o.targets) && isRecord(o.features) && isRecord(o.thresholds),
  );

  let portfolios = (Array.isArray(raw.portfolios) ? merged.portfolios : []).filter((p) => isRecord(p) && typeof p.id === 'string' && typeof p.name === 'string');
  if (!portfolios.some((p) => !p.archived)) portfolios = [...portfolios.filter((p) => p.id !== 'pf_core'), firstPortfolio()];
  const firstOpen = portfolios.find((p) => !p.archived) ?? firstPortfolio();
  const portfolioIds = new Set(portfolios.map((p) => p.id));

  const cleanBuild = <T extends DeviceBuild>(b: T): T => {
    const slots = new Set(CATEGORIES[b.category].slots.map((s) => s.id));
    const kept: DeviceParts = {};
    for (const [slot, id] of Object.entries(b.parts ?? {})) {
      if (slots.has(slot as SlotId) && typeof id === 'string' && findPart({ parts }, id)) kept[slot as SlotId] = id;
    }
    return {
      ...b,
      name: text(b.name, ''),
      parts: kept,
      osId: systems.some((o) => o.id === b.osId) ? b.osId : null,
      price: Math.max(0, num(b.price, 0)),
      portfolioId: portfolioIds.has(b.portfolioId) ? b.portfolioId : firstOpen.id,
    };
  };

  const devices = (Array.isArray(raw.devices) ? merged.devices : [])
    .filter((d) => isRecord(d) && typeof d.id === 'string' && CATEGORY_IDS.includes(d.category))
    .map((d): Device => {
      const clean = cleanBuild(d);
      const whole = clean.osId !== null && CATEGORIES[clean.category].slots.every((s) => clean.parts[s.id] !== undefined);
      return {
        ...clean,
        // A catalog device that lost a part goes back to draft rather than selling broken.
        status: whole ? oneOf(d.status, ['draft', 'active', 'discontinued'] as const, 'draft') : d.status === 'discontinued' ? 'discontinued' : 'draft',
        stock: Math.max(0, Math.floor(num(d.stock, 0))),
        unitsBuilt: num(d.unitsBuilt, 0),
        unitsSold: num(d.unitsSold, 0),
        revenue: num(d.revenue, 0),
        ratingSum: num(d.ratingSum, 0),
        ratingCount: num(d.ratingCount, 0),
        createdDay: num(d.createdDay, 1),
      };
    });
  const sellable = new Set(devices.filter((d) => d.status === 'active').map((d) => d.id));

  const room = {
    tier: oneOf(roomRaw.tier, ROOM_TIERS.map((t) => t.tier), 1),
    floor: oneOf(roomRaw.floor, ['concrete', 'oak', 'terrazzo'] as const, 'oak'),
    wall: oneOf(roomRaw.wall, ['chalk', 'sage', 'graphite'] as const, 'chalk'),
  };
  const candidates = (Array.isArray(raw.fixtures) ? merged.fixtures : []).filter((f) => isRecord(f) && typeof f.id === 'string' && f.kind in FIXTURES);
  const checkout = candidates.find((f) => f.kind === 'checkout') ?? (emptyShopFixtures()[0] as Fixture);
  const fixtures: Fixture[] = [placementProblem(checkout, room, []) === null ? checkout : (emptyShopFixtures()[0] as Fixture)];
  for (const f of candidates) {
    if (f.kind === 'checkout') continue;
    const stands = Array.isArray(f.deviceIds) ? f.deviceIds : [];
    const clean: Fixture = {
      ...f,
      rot: f.rot === 1 ? 1 : 0,
      deviceIds: Array.from({ length: FIXTURES[f.kind].stands }, (_, i) => {
        const id = stands[i];
        return typeof id === 'string' && sellable.has(id) ? id : null;
      }),
    };
    if (placementProblem(clean, room, fixtures) === null) fixtures.push(clean);
  }

  const benchRaw = isRecord(raw.bench) && isRecord(raw.bench.build) ? merged.bench : null;
  const benchOk = benchRaw !== null && CATEGORY_IDS.includes(benchRaw.build.category);
  const editing = benchOk ? devices.find((d) => d.id === benchRaw.editingId && d.status === 'draft') : undefined;

  // Ids must stay unique, so the counter never sits below one already in use.
  const highest = Math.max(
    0,
    ...[...parts, ...systems, ...devices, ...portfolios, ...fixtures].map((x) => Number(/_(\d+)$/.exec(x.id)?.[1] ?? 0)),
  );

  return {
    ...base,
    schemaVersion: SCHEMA_VERSION,
    companyName: text(raw.companyName, 'My company'),
    founded: raw.founded === true,
    cash: num(raw.cash, base.cash),
    reputation: clamp(num(raw.reputation, 30), 0, 100),
    level: clamp(Math.floor(num(raw.level, 1)), 1, 6),
    lifetimeRevenue: num(raw.lifetimeRevenue, 0),
    loanBalance: Math.max(0, num(raw.loanBalance, 0)),
    clock: { day: Math.max(1, Math.floor(num(clock.day, 1))), minute: num(clock.minute, base.clock.minute) },
    speed: oneOf(raw.speed, [0, 1, 2] as const, 1),
    nextId: Math.max(num(raw.nextId, 1), highest + 1),
    parts,
    systems,
    devices,
    portfolios,
    activePortfolioId: portfolios.some((p) => p.id === raw.activePortfolioId) ? (raw.activePortfolioId as string) : firstOpen.id,
    fixtures,
    room,
    reviews: list(raw.reviews) as unknown as GameState['reviews'],
    ledger: list(raw.ledger) as unknown as GameState['ledger'],
    history: list(raw.history) as unknown as GameState['history'],
    pendingReturns: list(raw.pendingReturns) as unknown as GameState['pendingReturns'],
    today: { ...base.today, ...(isRecord(raw.today) ? raw.today : {}) },
    bench: benchOk ? { build: cleanBuild(benchRaw.build), editingId: editing?.id ?? null } : { build: makeEmptyBuild('phone', firstOpen.id), editingId: null },
    settings: {
      theme: oneOf(settings.theme, ['light', 'dark', 'system'] as const, 'system'),
      currency: oneOf(settings.currency, ['USD', 'EUR', 'GBP', 'EGP'] as const, 'USD'),
      units: oneOf(settings.units, ['metric', 'imperial'] as const, 'metric'),
    },
  };
};

export const parseSave = (json: string): GameState => {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new Error('This file is damaged or is not a FoundryOS save.');
  }
  return repair(migrate(raw));
};

export interface LoadResult {
  state: GameState;
  /** Set when an existing save could not be read. The original is kept under BACKUP_KEY. */
  problem: string | null;
}

export const loadGame = (storage: Pick<Storage, 'getItem' | 'setItem'>): LoadResult => {
  let json: string | null = null;
  try {
    json = storage.getItem(SAVE_KEY);
  } catch {
    return { state: createInitialState(), problem: 'This browser is blocking storage, so progress cannot be saved.' };
  }
  if (json === null) return { state: createInitialState(), problem: null };
  try {
    return { state: parseSave(json), problem: null };
  } catch (error) {
    try {
      storage.setItem(BACKUP_KEY, json);
    } catch {
      // Storage is full. The unreadable save is still under SAVE_KEY until the next autosave.
    }
    return { state: createInitialState(), problem: error instanceof Error ? error.message : 'The save could not be read.' };
  }
};

export const exportFileName = (state: GameState): string => {
  const slug = state.companyName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'company';
  return `foundryos-${slug}-day-${state.clock.day}.json`;
};
